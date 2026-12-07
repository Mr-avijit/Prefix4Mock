// backend/src/services/refund-reversal.service.ts
import crypto from 'crypto';
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { MathGuard } from './mathguard.service';

// =============================================================================
// ERROR HIERARCHY
// =============================================================================

export class RefundReversalError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(message: string, statusCode = 400, code = 'REFUND_REVERSAL_ERROR') {
    super(message);
    this.name = 'RefundReversalError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export interface ProcessRefundReversalInput {
  paymentId: string;
  razorpayRefundId: string;
  refundAmountPaise: bigint;
  isFullRefund: boolean;
  isChargeback?: boolean;
  refundId?: string | null;
  reason?: string;
}

export interface RefundReversalResult {
  reversed: boolean;
  earningId: string | null;
  partnerId: string | null;
  reversalId?: string | null;
  reversalType: 'full_refund' | 'partial_refund' | 'chargeback';
  reversedCommissionPaise: bigint;
  status:
    | 'hold_reversed'
    | 'balance_debited'
    | 'clawback_liability_created'
    | 'clawback_voided'
    | 'unattributed'
    | 'already_reversed'
    | 'simulation_only';
  reason: string;
  idempotencyKey?: string;
  metadata?: Record<string, any>;
}

export interface PayoutOutcomeTransitionInput {
  payoutId: string;
  outcome: 'completed' | 'failed';
  actorId?: string | null;
  actorRole?: 'admin' | 'system' | 'webhook';
  referenceNumber?: string | null;
  invoiceNumber?: string | null;
  failureReason?: string | null;
}

export interface PayoutOutcomeTransitionResult {
  payoutId: string;
  partnerId: string;
  status: 'completed' | 'failed';
  settledAllocationsCount: number;
  releasedAllocationsCount: number;
  voidedReversalsCount: number;
  releasedEarningsCount: number;
  reversedEarningsCount: number;
  paidEarningsCount: number;
}

export interface PartnerCommissionReversalRecord {
  id: string;
  earning_id: string;
  payment_id: string;
  refund_id: string | null;
  partner_id: string;
  reversal_type: string;
  reversed_commission_paise: bigint;
  status: string;
  idempotency_key: string;
  reason: string;
  processed_at: Date;
  created_at: Date;
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class RefundReversalService {
  /**
   * Mock Store Override for testing and unapplied migration environments
   */
  private static mockStoreOverride: {
    partners: Map<string, any>;
    payouts: Map<string, any>;
    attributions: Map<string, any>;
    earnings: Map<string, any>;
    earningEvents: Map<string, any>;
    reversals: Map<string, PartnerCommissionReversalRecord>;
    clawbackAllocations: Map<string, any>;
    auditLogs: Map<string, any>;
  } | null = null;

  public static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      RefundReversalService.mockStoreOverride = {
        partners: new Map(),
        payouts: new Map(),
        attributions: new Map(),
        earnings: new Map(),
        earningEvents: new Map(),
        reversals: new Map(),
        clawbackAllocations: new Map(),
        auditLogs: new Map(),
      };
    } else {
      RefundReversalService.mockStoreOverride = null;
    }
  }

  private static lockOrderObserver:
    | ((event: { level: 'L1' | 'L2' | 'L3' | 'L4a' | 'L4b'; target: string }) => void)
    | null = null;

  public static setLockOrderObserver(
    observer: ((event: { level: 'L1' | 'L2' | 'L3' | 'L4a' | 'L4b'; target: string }) => void) | null
  ): void {
    RefundReversalService.lockOrderObserver = observer;
  }

  private static emitLockOrder(
    level: 'L1' | 'L2' | 'L3' | 'L4a' | 'L4b',
    target: string
  ): void {
    if (RefundReversalService.lockOrderObserver) {
      RefundReversalService.lockOrderObserver({ level, target });
    }
  }

  public static getMockStore(): typeof RefundReversalService.mockStoreOverride {
    return RefundReversalService.mockStoreOverride;
  }

  /**
   * Evaluates and records partner commission reversals triggered by confirmed refund or chargeback events
   * under monotonic lock order:
   *   partners (L1) -> partner_payouts (L2) -> partner_earnings (L3) ->
   *   partner_commission_reversals (L4a) -> partner_payout_clawback_allocations (L4b) -> append-only events (L5)
   */
  public static async processRefundReversal(
    input: ProcessRefundReversalInput
  ): Promise<RefundReversalResult> {
    if (RefundReversalService.mockStoreOverride) {
      return RefundReversalService.processReversalInTx(null, input);
    }

    const prisma = getPrismaClient();
    try {
      return await (prisma as any).$transaction(
        async (tx: any) => RefundReversalService.processReversalInTx(tx, input),
        { maxWait: 10000, timeout: 20000 }
      );
    } catch (err: any) {
      if (err instanceof RefundReversalError) throw err;
      logger.error('[RefundReversalService] processRefundReversal TX failed:', err?.message || err);
      throw new RefundReversalError(
        `Failed to process refund reversal: ${err?.message || String(err)}`,
        500,
        'REFUND_REVERSAL_TX_FAILED'
      );
    }
  }

  /**
   * Transitions a 'processing' payout to either 'completed' or 'failed' under monotonic lock order,
   * settling or releasing clawback allocations and resolving Scenario E provisional clawbacks cleanly.
   */
  public static async handleProcessingPayoutOutcome(
    input: PayoutOutcomeTransitionInput
  ): Promise<PayoutOutcomeTransitionResult> {
    if (RefundReversalService.mockStoreOverride) {
      return RefundReversalService.transitionProcessingPayoutInTx(null, input);
    }

    const prisma = getPrismaClient();
    try {
      return await (prisma as any).$transaction(
        async (tx: any) => RefundReversalService.transitionProcessingPayoutInTx(tx, input),
        { maxWait: 10000, timeout: 20000 }
      );
    } catch (err: any) {
      if (err instanceof RefundReversalError) throw err;
      logger.error('[RefundReversalService] handleProcessingPayoutOutcome TX failed:', err?.message || err);
      throw new RefundReversalError(
        `Failed to transition payout '${input.payoutId}' to '${input.outcome}': ${err?.message || String(err)}`,
        500,
        'PAYOUT_OUTCOME_TX_FAILED'
      );
    }
  }

  private static async processReversalInTx(
    tx: any | null,
    input: ProcessRefundReversalInput
  ): Promise<RefundReversalResult> {
    const { paymentId, razorpayRefundId, refundAmountPaise, isFullRefund, isChargeback, refundId, reason } = input;
    const reversalType: 'full_refund' | 'partial_refund' | 'chargeback' = isChargeback
      ? 'chargeback'
      : isFullRefund
        ? 'full_refund'
        : 'partial_refund';

    MathGuard.assertNonNegative(refundAmountPaise, 'refundAmountPaise');

    // 1. Identify Payment Attribution Snapshot
    const attribution = await RefundReversalService.findPaymentAttribution(paymentId, tx);
    if (!attribution || !attribution.partner_id) {
      return {
        reversed: false,
        earningId: null,
        partnerId: null,
        reversalType,
        reversedCommissionPaise: 0n,
        status: 'unattributed',
        reason: 'Payment has no associated partner attribution (organic or unattributed transaction).',
      };
    }

    const partnerId: string = attribution.partner_id;

    // 2. Strictly Monotonic Lock Hierarchy:
    //    L1 partners -> L2 all candidate partner_payouts -> L3 partner_earnings (sorted) -> L4a reversals -> L4b allocations
    await RefundReversalService.lockPartnerL1(partnerId, tx);

    const preEarning = await RefundReversalService.findPartnerEarningUnlocked(paymentId, tx);
    if (preEarning && preEarning.partner_id !== partnerId) {
      throw new RefundReversalError(
        `Cross-partner ownership mismatch between attribution partner '${partnerId}' and earning '${preEarning.id}'.`,
        409,
        'PARTNER_OWNERSHIP_MISMATCH'
      );
    }

    const idempotencyKey = RefundReversalService.deriveBoundedKey(
      'rev',
      `rev_${preEarning ? preEarning.id : paymentId}_${razorpayRefundId}`
    );

    const prePayoutId = preEarning?.payout_id || null;

    // Pre-acquire ALL candidate L2 payout locks for this partner BEFORE acquiring any L3 earning locks.
    // This eliminates any possibility of L3 -> L2 lock-order inversion.
    const lockedPayouts = await RefundReversalService.lockCandidatePayoutsL2(
      partnerId,
      prePayoutId,
      tx
    );
    const lockedPayoutsById = new Map<string, any>();
    for (const p of lockedPayouts) {
      lockedPayoutsById.set(p.id, p);
    }

    const lockedEarningsBatch = preEarning
      ? await RefundReversalService.lockTargetAndPayoutEarningsL3(
          partnerId,
          preEarning.id,
          prePayoutId,
          tx
        )
      : [];
    const earning = preEarning
      ? lockedEarningsBatch.find((e: any) => e.id === preEarning.id) || null
      : null;

    if (earning && earning.partner_id !== partnerId) {
      throw new RefundReversalError(
        `Cross-partner ownership mismatch detected on locked earning '${earning.id}'.`,
        409,
        'PARTNER_OWNERSHIP_MISMATCH'
      );
    }

    let lockedPayout: any | null = null;
    if (earning?.payout_id) {
      lockedPayout = lockedPayoutsById.get(earning.payout_id) || null;
      if (prePayoutId !== earning.payout_id) {
        // Never acquire L2 after L3 (zero L3 -> L2 inversion permitted).
        throw new RefundReversalError(
          `Concurrent payout attachment state change detected on earning '${earning.id}'; retry transaction cleanly under L1->L2->L3.`,
          409,
          'LOCK_ORDER_STATE_CHANGED'
        );
      }
      if (!lockedPayout && earning.status === 'reserved') {
        throw new RefundReversalError(
          `Reserved earning '${earning.id}' references missing or cross-partner payout '${earning.payout_id}'.`,
          409,
          'PARTNER_OWNERSHIP_MISMATCH'
        );
      }
    }

    // 3. Idempotency Check inside locked transaction
    const existingReversal = await RefundReversalService.findExistingReversal(idempotencyKey, tx);
    if (existingReversal) {
      logger.info(`[RefundReversalService] Refund reversal already processed for idempotency key ${idempotencyKey}`);
      return {
        reversed: true,
        earningId: existingReversal.earning_id,
        partnerId: existingReversal.partner_id,
        reversalId: existingReversal.id,
        reversalType: existingReversal.reversal_type as any,
        reversedCommissionPaise: BigInt(existingReversal.reversed_commission_paise),
        status: 'already_reversed',
        reason: 'Refund reversal was already executed previously (idempotent duplicate skipped).',
        idempotencyKey,
      };
    }

    // 4. Missing Earning / Unapproved Policy Gate (NO dummy UUID FK violation!)
    if (!earning) {
      const noEarningReason =
        attribution.policy_approval_status !== 'approved'
          ? `Commission policy '${attribution.policy_version}' is '${attribution.policy_approval_status}'. No partner_earnings record exists; zero financial reversal row required.`
          : `No active partner_earnings record exists for payment '${paymentId}'; zero financial liability to reverse.`;

      return {
        reversed: false,
        earningId: null,
        partnerId,
        reversalId: null,
        reversalType,
        reversedCommissionPaise: 0n,
        status: 'hold_reversed',
        reason: noEarningReason,
        idempotencyKey,
        metadata: { noActiveEarning: true },
      };
    }

    if (attribution.policy_approval_status !== 'approved') {
      const unapprovedReason = `Commission policy '${attribution.policy_version}' is '${attribution.policy_approval_status}'. Refund recorded against existing earning with 0 paise debit.`;
      const reversalRecord = await RefundReversalService.saveReversalRecord(
        {
          earning_id: earning.id,
          payment_id: paymentId,
          refund_id: refundId || null,
          partner_id: partnerId,
          reversal_type: reversalType,
          reversed_commission_paise: 0n,
          status: 'hold_reversed',
          idempotency_key: idempotencyKey,
          reason: `${reason || 'Customer refund'} | ${unapprovedReason}`,
        },
        tx
      );

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalId: reversalRecord.id,
        reversalType,
        reversedCommissionPaise: 0n,
        status: 'hold_reversed',
        reason: unapprovedReason,
        idempotencyKey,
      };
    }

    // 5. Partial Refund Gate (Simulation-only unless business policy is approved)
    const earningAmountPaise = BigInt(earning.earned_amount_paise);
    if (!isFullRefund && !isChargeback) {
      const grossPaise = BigInt(attribution.gross_order_paise || 1n);
      const simulatedReversalPaise = grossPaise > 0n ? (earningAmountPaise * refundAmountPaise) / grossPaise : 0n;
      const partialReason = `Partial refund detected (₹${MathGuard.toINR(refundAmountPaise)}). Proportional partial refund commission policy is NOT approved. Recorded simulation snapshot only (simulated: ₹${MathGuard.toINR(simulatedReversalPaise)}); no balance debited.`;

      const reversalRecord = await RefundReversalService.saveReversalRecord(
        {
          earning_id: earning.id,
          payment_id: paymentId,
          refund_id: refundId || null,
          partner_id: partnerId,
          reversal_type: 'partial_refund',
          reversed_commission_paise: 0n,
          status: 'hold_reversed',
          idempotency_key: idempotencyKey,
          reason: partialReason,
        },
        tx
      );

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalId: reversalRecord.id,
        reversalType: 'partial_refund',
        reversedCommissionPaise: 0n,
        status: 'simulation_only',
        reason: partialReason,
        idempotencyKey,
        metadata: {
          simulatedReversalPaise: simulatedReversalPaise.toString(),
          refundAmountPaise: refundAmountPaise.toString(),
        },
      };
    }

    // 6. Full Refund / Chargeback Scenarios A–G
    // Scenario A: pending earning
    if (earning.status === 'pending') {
      const rev = await RefundReversalService.executeSimpleEarningReversal(
        {
          earning,
          paymentId,
          partnerId,
          refundId,
          idempotencyKey,
          reversalType,
          reversalAmountPaise: earningAmountPaise,
          balanceBucket: 'pending',
          reversalStatus: 'hold_reversed',
          eventType: isChargeback ? 'reversed_dispute' : 'reversed_refund',
          reason: reason || 'Customer full refund processed (pending earning hold reversed)',
        },
        tx
      );

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalId: rev.id,
        reversalType,
        reversedCommissionPaise: earningAmountPaise,
        status: 'hold_reversed',
        reason: 'Scenario A: Pending earning reversed and prevented from maturing.',
        idempotencyKey,
      };
    }

    // Scenario B: available (unreserved) earning
    if (earning.status === 'available' && !earning.payout_id) {
      const rev = await RefundReversalService.executeSimpleEarningReversal(
        {
          earning,
          paymentId,
          partnerId,
          refundId,
          idempotencyKey,
          reversalType,
          reversalAmountPaise: earningAmountPaise,
          balanceBucket: 'available',
          reversalStatus: 'balance_debited',
          eventType: isChargeback ? 'reversed_dispute' : 'reversed_refund',
          reason: reason || 'Customer full refund processed (available earning debited)',
        },
        tx
      );

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalId: rev.id,
        reversalType,
        reversedCommissionPaise: earningAmountPaise,
        status: 'balance_debited',
        reason: 'Scenario B: Available partner commission debited in append-only ledger.',
        idempotencyKey,
      };
    }

    // Scenarios C, D, E: reserved earning linked to an active payout
    if (earning.status === 'reserved' && lockedPayout) {
      // Scenarios C & D: Payout is 'requested' or 'pending' -> auto-reject payout, reverse E1, release siblings & allocations
      if (lockedPayout.status === 'requested' || lockedPayout.status === 'pending') {
        const rev = await RefundReversalService.executeReservedPreProcessingRejection(
          {
            payout: lockedPayout,
            refundedEarning: earning,
            preLockedPayoutEarnings: lockedEarningsBatch.filter(
              (e: any) => e.payout_id === lockedPayout.id
            ),
            paymentId,
            partnerId,
            refundId,
            idempotencyKey,
            reversalType,
            reversalAmountPaise: earningAmountPaise,
            reason: reason || 'Customer refund on reserved earning forced payout rejection',
          },
          tx
        );

        return {
          reversed: true,
          earningId: earning.id,
          partnerId,
          reversalId: rev.id,
          reversalType,
          reversedCommissionPaise: earningAmountPaise,
          status: 'balance_debited',
          reason: `Scenario C/D: Payout '${lockedPayout.id}' (${lockedPayout.status}) auto-rejected; refunded earning reversed and siblings/allocations released.`,
          idempotencyKey,
          metadata: { autoRejectedPayoutId: lockedPayout.id, priorPayoutStatus: lockedPayout.status },
        };
      }

      // Scenario E: Payout is in-flight ('processing') -> keep payout & earning locked, create provisional clawback
      if (lockedPayout.status === 'processing') {
        const rev = await RefundReversalService.executeScenarioEProvisionalClawback(
          {
            payout: lockedPayout,
            earning,
            paymentId,
            partnerId,
            refundId,
            idempotencyKey,
            reversalType,
            reversalAmountPaise: earningAmountPaise,
            reason: reason || 'In-flight refund during processing payout; provisional clawback created',
          },
          tx
        );

        return {
          reversed: true,
          earningId: earning.id,
          partnerId,
          reversalId: rev.id,
          reversalType,
          reversedCommissionPaise: earningAmountPaise,
          status: 'clawback_liability_created',
          reason: `Scenario E: Payout '${lockedPayout.id}' is processing; provisional clawback liability recorded pending settlement outcome.`,
          idempotencyKey,
          metadata: { provisionalPayoutId: lockedPayout.id },
        };
      }
    }

    // Scenarios F & G: Earning already paid out (immutable completed payout) -> clawback liability
    if (earning.status === 'paid' || (lockedPayout && lockedPayout.status === 'completed')) {
      const rev = await RefundReversalService.executePaidClawbackLiability(
        {
          earning,
          paymentId,
          partnerId,
          refundId,
          idempotencyKey,
          reversalType,
          reversalAmountPaise: earningAmountPaise,
          reason:
            reason ||
            (isChargeback
              ? 'Scenario G: Post-payout chargeback incurred; clawback liability recorded'
              : 'Scenario F: Post-payout refund incurred; clawback liability recorded'),
        },
        tx
      );

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalId: rev.id,
        reversalType,
        reversedCommissionPaise: earningAmountPaise,
        status: 'clawback_liability_created',
        reason: isChargeback
          ? 'Scenario G: Chargeback on completed payout recorded as clawback liability.'
          : 'Scenario F: Refund on completed payout recorded as clawback liability.',
        idempotencyKey,
      };
    }

    // Already reversed, cancelled, or unsupported terminal state
    return {
      reversed: false,
      earningId: earning.id,
      partnerId,
      reversalType,
      reversedCommissionPaise: 0n,
      status: 'already_reversed',
      reason: `Earning status is '${earning.status}'; no further reversal needed.`,
      idempotencyKey,
    };
  }

  // ===========================================================================
  // SCENARIO EXECUTION HELPERS (DB TRANSACTIONS + MOCK STORE PARITY)
  // ===========================================================================

  private static async executeSimpleEarningReversal(
    params: {
      earning: any;
      paymentId: string;
      partnerId: string;
      refundId?: string | null;
      idempotencyKey: string;
      reversalType: string;
      reversalAmountPaise: bigint;
      balanceBucket: 'pending' | 'available';
      reversalStatus: 'hold_reversed' | 'balance_debited';
      eventType: 'reversed_refund' | 'reversed_dispute';
      reason: string;
    },
    tx: any | null
  ): Promise<PartnerCommissionReversalRecord> {
    const now = new Date();
    const eventRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      partner_id: params.partnerId,
      event_type: params.eventType,
      amount_paise: params.reversalAmountPaise,
      balance_bucket: params.balanceBucket,
      balance_after_paise: 0n,
      idempotency_key: RefundReversalService.deriveBoundedKey('evt', `event_${params.idempotencyKey}`),
      reason: params.reason,
      actor_id: null,
      metadata: {
        reversedAt: now.toISOString(),
        paymentId: params.paymentId,
      },
      created_at: now,
    };

    const reversalRecord: PartnerCommissionReversalRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      payment_id: params.paymentId,
      refund_id: params.refundId || null,
      partner_id: params.partnerId,
      reversal_type: params.reversalType,
      reversed_commission_paise: params.reversalAmountPaise,
      status: params.reversalStatus,
      idempotency_key: params.idempotencyKey,
      reason: params.reason,
      processed_at: now,
      created_at: now,
    };

    if (RefundReversalService.mockStoreOverride) {
      const e = RefundReversalService.mockStoreOverride.earnings.get(params.earning.id);
      if (e) {
        e.status = 'reversed';
        e.payout_id = null;
        e.updated_at = now;
      }
      RefundReversalService.mockStoreOverride.earningEvents.set(eventRecord.id, eventRecord);
      RefundReversalService.mockStoreOverride.reversals.set(reversalRecord.id, reversalRecord);
      return reversalRecord;
    }

    const upd = await (tx as any).partner_earnings.updateMany({
      where: { id: params.earning.id, status: params.earning.status },
      data: { status: 'reversed', payout_id: null, updated_at: now },
    });
    if (upd.count !== 1) {
      throw new RefundReversalError(
        `Concurrent status modification on earning '${params.earning.id}' prevented reversal.`,
        409,
        'CONCURRENT_EARNING_UPDATE'
      );
    }

    await (tx as any).partner_earning_events.create({ data: eventRecord });
    return await (tx as any).partner_commission_reversals.create({ data: reversalRecord });
  }

  private static async executeReservedPreProcessingRejection(
    params: {
      payout: any;
      refundedEarning: any;
      preLockedPayoutEarnings?: any[];
      paymentId: string;
      partnerId: string;
      refundId?: string | null;
      idempotencyKey: string;
      reversalType: string;
      reversalAmountPaise: bigint;
      reason: string;
    },
    tx: any | null
  ): Promise<PartnerCommissionReversalRecord> {
    const now = new Date();
    const priorStatus = params.payout.status;
    const failureReason = `RESERVED_EARNING_REFUNDED: ${params.reason}`;

    // Reuse deterministic L3 payout earnings batch already acquired in Step 2 (no duplicate unordered L3 lock)
    const allPayoutEarnings =
      params.preLockedPayoutEarnings && params.preLockedPayoutEarnings.length > 0
        ? params.preLockedPayoutEarnings
        : await RefundReversalService.lockPayoutEarningsL3(params.payout.id, tx);
    const siblings = allPayoutEarnings.filter((e: any) => e.id !== params.refundedEarning.id && e.status === 'reserved');
    const reservedAllocs = await RefundReversalService.lockPayoutAllocationsL4b(params.payout.id, 'reserved', tx);

    const reversalRecord: PartnerCommissionReversalRecord = {
      id: crypto.randomUUID(),
      earning_id: params.refundedEarning.id,
      payment_id: params.paymentId,
      refund_id: params.refundId || null,
      partner_id: params.partnerId,
      reversal_type: params.reversalType,
      reversed_commission_paise: params.reversalAmountPaise,
      status: 'balance_debited',
      idempotency_key: params.idempotencyKey,
      reason: params.reason,
      processed_at: now,
      created_at: now,
    };

    const refundEvt = {
      id: crypto.randomUUID(),
      earning_id: params.refundedEarning.id,
      partner_id: params.partnerId,
      event_type: params.reversalType === 'chargeback' ? 'reversed_dispute' : 'reversed_refund',
      amount_paise: params.reversalAmountPaise,
      balance_bucket: 'locked',
      balance_after_paise: 0n,
      idempotency_key: RefundReversalService.deriveBoundedKey('evt', `event_${params.idempotencyKey}`),
      reason: params.reason,
      actor_id: null,
      metadata: {
        payoutId: params.payout.id,
        priorPayoutStatus: priorStatus,
        paymentId: params.paymentId,
      },
      created_at: now,
    };

    if (RefundReversalService.mockStoreOverride) {
      const store = RefundReversalService.mockStoreOverride;
      const p = store.payouts.get(params.payout.id);
      if (p) {
        p.status = 'rejected';
        p.failure_reason = failureReason;
        p.reviewed_at = now;
        p.updated_at = now;
      }
      const re = store.earnings.get(params.refundedEarning.id);
      if (re) {
        re.status = 'reversed';
        re.payout_id = null;
        re.updated_at = now;
      }
      store.earningEvents.set(refundEvt.id, refundEvt);
      store.reversals.set(reversalRecord.id, reversalRecord);

      for (const sib of siblings) {
        const sRow = store.earnings.get(sib.id);
        if (sRow) {
          sRow.status = 'available';
          sRow.payout_id = null;
          sRow.updated_at = now;
        }
        const relEvt = {
          id: crypto.randomUUID(),
          earning_id: sib.id,
          partner_id: params.partnerId,
          event_type: 'payout_released',
          amount_paise: BigInt(sib.earned_amount_paise),
          balance_bucket: 'available',
          balance_after_paise: BigInt(sib.earned_amount_paise),
          idempotency_key: RefundReversalService.deriveBoundedKey('rel', `rel_${params.payout.id}_${sib.id}`),
          reason: `Released from rejected payout ${params.payout.id}`,
          actor_id: null,
          metadata: { payoutId: params.payout.id },
          created_at: now,
        };
        store.earningEvents.set(relEvt.id, relEvt);
      }

      for (const alloc of reservedAllocs) {
        const aRow = store.clawbackAllocations.get(alloc.id);
        if (aRow) {
          aRow.status = 'released';
          aRow.released_at = now;
          aRow.updated_at = now;
        }
      }

      const auditId = crypto.randomUUID();
      store.auditLogs.set(auditId, {
        id: auditId,
        payout_id: params.payout.id,
        partner_id: params.partnerId,
        actor_id: null,
        actor_role: 'system',
        action: 'payout_auto_rejected_on_refund',
        from_status: priorStatus,
        to_status: 'rejected',
        reason: failureReason,
        metadata: { refundedEarningId: params.refundedEarning.id },
        created_at: now,
      });

      return reversalRecord;
    }

    // Update payout status ONLY (preserving immutable reservation-time snapshot fields per Section 2B trigger)
    await (tx as any).partner_payouts.update({
      where: { id: params.payout.id },
      data: {
        status: 'rejected',
        failure_reason: failureReason,
        reviewed_at: now,
        updated_at: now,
      },
    });

    await (tx as any).partner_earnings.update({
      where: { id: params.refundedEarning.id },
      data: { status: 'reversed', payout_id: null, updated_at: now },
    });
    await (tx as any).partner_earning_events.create({ data: refundEvt });
    const createdReversal = await (tx as any).partner_commission_reversals.create({ data: reversalRecord });

    for (const sib of siblings) {
      await (tx as any).partner_earnings.update({
        where: { id: sib.id },
        data: { status: 'available', payout_id: null, updated_at: now },
      });
      await (tx as any).partner_earning_events.create({
        data: {
          id: crypto.randomUUID(),
          earning_id: sib.id,
          partner_id: params.partnerId,
          event_type: 'payout_released',
          amount_paise: BigInt(sib.earned_amount_paise),
          balance_bucket: 'available',
          balance_after_paise: BigInt(sib.earned_amount_paise),
          idempotency_key: RefundReversalService.deriveBoundedKey('rel', `rel_${params.payout.id}_${sib.id}`),
          reason: `Released from auto-rejected payout ${params.payout.id}`,
          actor_id: null,
          metadata: { payoutId: params.payout.id },
          created_at: now,
        },
      });
    }

    if (reservedAllocs.length > 0) {
      await (tx as any).partner_payout_clawback_allocations.updateMany({
        where: { payout_id: params.payout.id, status: 'reserved' },
        data: { status: 'released', released_at: now, updated_at: now },
      });
    }

    await (tx as any).partner_payout_audit_logs.create({
      data: {
        id: crypto.randomUUID(),
        payout_id: params.payout.id,
        partner_id: params.partnerId,
        actor_id: null,
        actor_role: 'system',
        action: 'payout_auto_rejected_on_refund',
        from_status: priorStatus,
        to_status: 'rejected',
        reason: failureReason,
        metadata: { refundedEarningId: params.refundedEarning.id },
        created_at: now,
      },
    });

    return createdReversal;
  }

  private static async executeScenarioEProvisionalClawback(
    params: {
      payout: any;
      earning: any;
      paymentId: string;
      partnerId: string;
      refundId?: string | null;
      idempotencyKey: string;
      reversalType: string;
      reversalAmountPaise: bigint;
      reason: string;
    },
    tx: any | null
  ): Promise<PartnerCommissionReversalRecord> {
    const now = new Date();
    const reversalId = crypto.randomUUID();
    const reversalRecord: PartnerCommissionReversalRecord = {
      id: reversalId,
      earning_id: params.earning.id,
      payment_id: params.paymentId,
      refund_id: params.refundId || null,
      partner_id: params.partnerId,
      reversal_type: params.reversalType,
      reversed_commission_paise: params.reversalAmountPaise,
      status: 'clawback_liability_created',
      idempotency_key: params.idempotencyKey,
      reason: params.reason,
      processed_at: now,
      created_at: now,
    };

    const eventRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      partner_id: params.partnerId,
      event_type: 'clawback_incurred',
      amount_paise: params.reversalAmountPaise,
      balance_bucket: 'locked',
      balance_after_paise: params.reversalAmountPaise,
      idempotency_key: RefundReversalService.deriveBoundedKey('evt', `event_${params.idempotencyKey}`),
      reason: params.reason,
      actor_id: null,
      metadata: {
        scenario: 'E',
        provisional_payout_id: params.payout.id,
        reversal_id: reversalId,
        paymentId: params.paymentId,
      },
      created_at: now,
    };

    if (RefundReversalService.mockStoreOverride) {
      const store = RefundReversalService.mockStoreOverride;
      store.reversals.set(reversalRecord.id, reversalRecord);
      store.earningEvents.set(eventRecord.id, eventRecord);
      const auditId = crypto.randomUUID();
      store.auditLogs.set(auditId, {
        id: auditId,
        payout_id: params.payout.id,
        partner_id: params.partnerId,
        actor_id: null,
        actor_role: 'system',
        action: 'in_flight_refund_provisional_clawback',
        from_status: 'processing',
        to_status: 'processing',
        reason: params.reason,
        metadata: { earningId: params.earning.id, reversalId },
        created_at: now,
      });
      return reversalRecord;
    }

    const createdReversal = await (tx as any).partner_commission_reversals.create({ data: reversalRecord });
    await (tx as any).partner_earning_events.create({ data: eventRecord });
    await (tx as any).partner_payout_audit_logs.create({
      data: {
        id: crypto.randomUUID(),
        payout_id: params.payout.id,
        partner_id: params.partnerId,
        actor_id: null,
        actor_role: 'system',
        action: 'in_flight_refund_provisional_clawback',
        from_status: 'processing',
        to_status: 'processing',
        reason: params.reason,
        metadata: { earningId: params.earning.id, reversalId },
        created_at: now,
      },
    });
    return createdReversal;
  }

  private static async executePaidClawbackLiability(
    params: {
      earning: any;
      paymentId: string;
      partnerId: string;
      refundId?: string | null;
      idempotencyKey: string;
      reversalType: string;
      reversalAmountPaise: bigint;
      reason: string;
    },
    tx: any | null
  ): Promise<PartnerCommissionReversalRecord> {
    const now = new Date();
    const reversalId = crypto.randomUUID();
    const reversalRecord: PartnerCommissionReversalRecord = {
      id: reversalId,
      earning_id: params.earning.id,
      payment_id: params.paymentId,
      refund_id: params.refundId || null,
      partner_id: params.partnerId,
      reversal_type: params.reversalType,
      reversed_commission_paise: params.reversalAmountPaise,
      status: 'clawback_liability_created',
      idempotency_key: params.idempotencyKey,
      reason: params.reason,
      processed_at: now,
      created_at: now,
    };

    const eventRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      partner_id: params.partnerId,
      event_type: 'clawback_incurred',
      amount_paise: params.reversalAmountPaise,
      balance_bucket: 'locked',
      balance_after_paise: params.reversalAmountPaise,
      idempotency_key: RefundReversalService.deriveBoundedKey('evt', `event_${params.idempotencyKey}`),
      reason: params.reason,
      actor_id: null,
      metadata: {
        payoutId: params.earning.payout_id,
        reversalId,
        paymentId: params.paymentId,
      },
      created_at: now,
    };

    if (RefundReversalService.mockStoreOverride) {
      RefundReversalService.mockStoreOverride.reversals.set(reversalRecord.id, reversalRecord);
      RefundReversalService.mockStoreOverride.earningEvents.set(eventRecord.id, eventRecord);
      return reversalRecord;
    }

    const createdReversal = await (tx as any).partner_commission_reversals.create({ data: reversalRecord });
    await (tx as any).partner_earning_events.create({ data: eventRecord });
    return createdReversal;
  }

  private static async transitionProcessingPayoutInTx(
    tx: any | null,
    input: PayoutOutcomeTransitionInput
  ): Promise<PayoutOutcomeTransitionResult> {
    const now = new Date();
    const prePayout = RefundReversalService.mockStoreOverride
      ? RefundReversalService.mockStoreOverride.payouts.get(input.payoutId)
      : await (tx as any).partner_payouts.findUnique({ where: { id: input.payoutId } });

    if (!prePayout) {
      throw new RefundReversalError(`Payout '${input.payoutId}' not found.`, 404, 'PAYOUT_NOT_FOUND');
    }

    // L1 partners -> L2 partner_payouts -> L3 partner_earnings -> L4a reversals -> L4b allocations
    await RefundReversalService.lockPartnerL1(prePayout.partner_id, tx);
    const payout = await RefundReversalService.lockPayoutL2(prePayout.id, tx);
    if (!payout || payout.status !== 'processing') {
      throw new RefundReversalError(
        `Payout '${input.payoutId}' is '${payout?.status}', expected 'processing'.`,
        409,
        'INVALID_PAYOUT_STATUS'
      );
    }

    const reservedEarnings = (await RefundReversalService.lockPayoutEarningsL3(payout.id, tx)).filter(
      (e: any) => e.status === 'reserved'
    );
    const earningIds = reservedEarnings.map((e: any) => e.id);
    const activeReversals = await RefundReversalService.lockReversalsForEarningsL4a(earningIds, tx);
    const reservedAllocs = await RefundReversalService.lockPayoutAllocationsL4b(payout.id, 'reserved', tx);

    let settledAllocationsCount = 0;
    let releasedAllocationsCount = 0;
    let voidedReversalsCount = 0;
    let releasedEarningsCount = 0;
    let reversedEarningsCount = 0;
    let paidEarningsCount = 0;

    if (input.outcome === 'completed') {
      const refNum = input.referenceNumber?.trim();
      if (!refNum) {
        throw new RefundReversalError('Reference number is required to complete payout.', 422, 'REFERENCE_REQUIRED');
      }

      if (RefundReversalService.mockStoreOverride) {
        const store = RefundReversalService.mockStoreOverride;
        const p = store.payouts.get(payout.id);
        p.status = 'completed';
        p.settled_at = now;
        p.reference_number = refNum;
        if (input.invoiceNumber) p.invoice_number = input.invoiceNumber;
        p.updated_at = now;

        for (const e of reservedEarnings) {
          const eRow = store.earnings.get(e.id);
          eRow.status = 'paid';
          eRow.updated_at = now;
          paidEarningsCount++;
          const evtId = crypto.randomUUID();
          store.earningEvents.set(evtId, {
            id: evtId,
            earning_id: e.id,
            partner_id: payout.partner_id,
            event_type: 'settled_paid',
            amount_paise: BigInt(e.earned_amount_paise),
            balance_bucket: 'locked',
            balance_after_paise: 0n,
            idempotency_key: RefundReversalService.deriveBoundedKey('stl', `settle_${payout.id}_${e.id}`),
            reason: `Settled in payout ${payout.id}`,
            actor_id: input.actorId || null,
            metadata: { payoutId: payout.id, referenceNumber: refNum },
            created_at: now,
          });
        }

        for (const a of reservedAllocs) {
          const aRow = store.clawbackAllocations.get(a.id);
          aRow.status = 'settled';
          aRow.settled_at = now;
          aRow.updated_at = now;
          settledAllocationsCount++;
          const evtId = crypto.randomUUID();
          store.earningEvents.set(evtId, {
            id: evtId,
            earning_id: a.earning_id,
            partner_id: payout.partner_id,
            event_type: 'clawback_settled',
            amount_paise: BigInt(a.allocated_amount_paise),
            balance_bucket: 'locked',
            balance_after_paise: 0n,
            idempotency_key: RefundReversalService.deriveBoundedKey('cbs', `cb_settle_${payout.id}_${a.reversal_id}`),
            reason: `Clawback allocation settled via payout ${payout.id}`,
            actor_id: input.actorId || null,
            metadata: { payoutId: payout.id, reversalId: a.reversal_id, allocationId: a.id },
            created_at: now,
          });
        }

        const auditId = crypto.randomUUID();
        store.auditLogs.set(auditId, {
          id: auditId,
          payout_id: payout.id,
          partner_id: payout.partner_id,
          actor_id: input.actorId || null,
          actor_role: input.actorRole || 'system',
          action: 'payout_completed',
          from_status: 'processing',
          to_status: 'completed',
          reason: `Settled with ref ${refNum}`,
          metadata: { invoiceNumber: input.invoiceNumber || null },
          created_at: now,
        });
      } else {
        await (tx as any).partner_payouts.update({
          where: { id: payout.id },
          data: {
            status: 'completed',
            settled_at: now,
            reference_number: refNum,
            invoice_number: input.invoiceNumber || undefined,
            updated_at: now,
          },
        });

        for (const e of reservedEarnings) {
          await (tx as any).partner_earnings.update({
            where: { id: e.id },
            data: { status: 'paid', updated_at: now },
          });
          paidEarningsCount++;
          await (tx as any).partner_earning_events.create({
            data: {
              id: crypto.randomUUID(),
              earning_id: e.id,
              partner_id: payout.partner_id,
              event_type: 'settled_paid',
              amount_paise: BigInt(e.earned_amount_paise),
              balance_bucket: 'locked',
              balance_after_paise: 0n,
              idempotency_key: RefundReversalService.deriveBoundedKey('stl', `settle_${payout.id}_${e.id}`),
              reason: `Settled in payout ${payout.id}`,
              actor_id: input.actorId || null,
              metadata: { payoutId: payout.id, referenceNumber: refNum },
              created_at: now,
            },
          });
        }

        for (const a of reservedAllocs) {
          await (tx as any).partner_payout_clawback_allocations.update({
            where: { id: a.id },
            data: { status: 'settled', settled_at: now, updated_at: now },
          });
          settledAllocationsCount++;
          await (tx as any).partner_earning_events.create({
            data: {
              id: crypto.randomUUID(),
              earning_id: a.earning_id,
              partner_id: payout.partner_id,
              event_type: 'clawback_settled',
              amount_paise: BigInt(a.allocated_amount_paise),
              balance_bucket: 'locked',
              balance_after_paise: 0n,
              idempotency_key: RefundReversalService.deriveBoundedKey('cbs', `cb_settle_${payout.id}_${a.reversal_id}`),
              reason: `Clawback allocation settled via payout ${payout.id}`,
              actor_id: input.actorId || null,
              metadata: { payoutId: payout.id, reversalId: a.reversal_id, allocationId: a.id },
              created_at: now,
            },
          });
        }

        await (tx as any).partner_payout_audit_logs.create({
          data: {
            id: crypto.randomUUID(),
            payout_id: payout.id,
            partner_id: payout.partner_id,
            actor_id: input.actorId || null,
            actor_role: input.actorRole || 'system',
            action: 'payout_completed',
            from_status: 'processing',
            to_status: 'completed',
            reason: `Settled with ref ${refNum}`,
            metadata: { invoiceNumber: input.invoiceNumber || null },
            created_at: now,
          },
        });
      }

      // Notice Scenario E provisional reversals stay 'clawback_liability_created' for future recovery!
      return {
        payoutId: payout.id,
        partnerId: payout.partner_id,
        status: 'completed',
        settledAllocationsCount,
        releasedAllocationsCount,
        voidedReversalsCount,
        releasedEarningsCount,
        reversedEarningsCount,
        paidEarningsCount,
      };
    }

    // Outcome === 'failed' (Scenario E recovery + unrelated clawback allocation release)
    const failReason = input.failureReason?.trim() || 'Payout disbursement failed';
    const scenarioEReversalByEarning = new Map<string, any[]>();
    for (const r of activeReversals) {
      if (r.status === 'clawback_liability_created') {
        const list = scenarioEReversalByEarning.get(r.earning_id) || [];
        list.push(r);
        scenarioEReversalByEarning.set(r.earning_id, list);
      }
    }

    if (RefundReversalService.mockStoreOverride) {
      const store = RefundReversalService.mockStoreOverride;
      const p = store.payouts.get(payout.id);
      // Financial snapshot columns on p remain UNCHANGED!
      p.status = 'failed';
      p.failure_reason = failReason;
      p.updated_at = now;

      for (const e of reservedEarnings) {
        const eRow = store.earnings.get(e.id);
        const provRevs = scenarioEReversalByEarning.get(e.id) || [];
        if (provRevs.length > 0) {
          eRow.status = 'reversed';
          eRow.payout_id = null;
          eRow.updated_at = now;
          reversedEarningsCount++;

          const revEvtId = crypto.randomUUID();
          store.earningEvents.set(revEvtId, {
            id: revEvtId,
            earning_id: e.id,
            partner_id: payout.partner_id,
            event_type: 'reversed_refund',
            amount_paise: BigInt(e.earned_amount_paise),
            balance_bucket: 'locked',
            balance_after_paise: 0n,
            idempotency_key: RefundReversalService.deriveBoundedKey('rvf', `rev_fail_${payout.id}_${e.id}`),
            reason: `In-flight refunded earning finalized reversed after payout ${payout.id} failed`,
            actor_id: input.actorId || null,
            metadata: { payoutId: payout.id },
            created_at: now,
          });

          for (const pr of provRevs) {
            const rRow = store.reversals.get(pr.id);
            rRow.status = 'clawback_voided';
            voidedReversalsCount++;
            const voidEvtId = crypto.randomUUID();
            store.earningEvents.set(voidEvtId, {
              id: voidEvtId,
              earning_id: e.id,
              partner_id: payout.partner_id,
              event_type: 'clawback_voided',
              amount_paise: BigInt(pr.reversed_commission_paise),
              balance_bucket: 'locked',
              balance_after_paise: 0n,
              idempotency_key: RefundReversalService.deriveBoundedKey('vcb', `void_cb_${payout.id}_${pr.id}`),
              reason: `Voided provisional Scenario E clawback after payout ${payout.id} failed`,
              actor_id: input.actorId || null,
              metadata: { payoutId: payout.id, reversalId: pr.id },
              created_at: now,
            });
          }
        } else {
          eRow.status = 'available';
          eRow.payout_id = null;
          eRow.updated_at = now;
          releasedEarningsCount++;

          const relEvtId = crypto.randomUUID();
          store.earningEvents.set(relEvtId, {
            id: relEvtId,
            earning_id: e.id,
            partner_id: payout.partner_id,
            event_type: 'payout_released',
            amount_paise: BigInt(e.earned_amount_paise),
            balance_bucket: 'available',
            balance_after_paise: BigInt(e.earned_amount_paise),
            idempotency_key: RefundReversalService.deriveBoundedKey('rel', `rel_${payout.id}_${e.id}`),
            reason: `Released back to available after payout ${payout.id} failed`,
            actor_id: input.actorId || null,
            metadata: { payoutId: payout.id },
            created_at: now,
          });
        }
      }

      for (const a of reservedAllocs) {
        const aRow = store.clawbackAllocations.get(a.id);
        aRow.status = 'released';
        aRow.released_at = now;
        aRow.updated_at = now;
        releasedAllocationsCount++;
      }

      const auditId = crypto.randomUUID();
      store.auditLogs.set(auditId, {
        id: auditId,
        payout_id: payout.id,
        partner_id: payout.partner_id,
        actor_id: input.actorId || null,
        actor_role: input.actorRole || 'system',
        action: 'payout_failed',
        from_status: 'processing',
        to_status: 'failed',
        reason: failReason,
        metadata: { voidedReversalsCount, releasedAllocationsCount, releasedEarningsCount, reversedEarningsCount },
        created_at: now,
      });
    } else {
      await (tx as any).partner_payouts.update({
        where: { id: payout.id },
        data: {
          status: 'failed',
          failure_reason: failReason,
          updated_at: now,
        },
      });

      for (const e of reservedEarnings) {
        const provRevs = scenarioEReversalByEarning.get(e.id) || [];
        if (provRevs.length > 0) {
          await (tx as any).partner_earnings.update({
            where: { id: e.id },
            data: { status: 'reversed', payout_id: null, updated_at: now },
          });
          reversedEarningsCount++;

          await (tx as any).partner_earning_events.create({
            data: {
              id: crypto.randomUUID(),
              earning_id: e.id,
              partner_id: payout.partner_id,
              event_type: 'reversed_refund',
              amount_paise: BigInt(e.earned_amount_paise),
              balance_bucket: 'locked',
              balance_after_paise: 0n,
              idempotency_key: RefundReversalService.deriveBoundedKey('rvf', `rev_fail_${payout.id}_${e.id}`),
              reason: `In-flight refunded earning finalized reversed after payout ${payout.id} failed`,
              actor_id: input.actorId || null,
              metadata: { payoutId: payout.id },
              created_at: now,
            },
          });

          for (const pr of provRevs) {
            await (tx as any).partner_commission_reversals.update({
              where: { id: pr.id },
              data: { status: 'clawback_voided' },
            });
            voidedReversalsCount++;

            await (tx as any).partner_earning_events.create({
              data: {
                id: crypto.randomUUID(),
                earning_id: e.id,
                partner_id: payout.partner_id,
                event_type: 'clawback_voided',
                amount_paise: BigInt(pr.reversed_commission_paise),
                balance_bucket: 'locked',
                balance_after_paise: 0n,
                idempotency_key: RefundReversalService.deriveBoundedKey('vcb', `void_cb_${payout.id}_${pr.id}`),
                reason: `Voided provisional Scenario E clawback after payout ${payout.id} failed`,
                actor_id: input.actorId || null,
                metadata: { payoutId: payout.id, reversalId: pr.id },
                created_at: now,
              },
            });
          }
        } else {
          await (tx as any).partner_earnings.update({
            where: { id: e.id },
            data: { status: 'available', payout_id: null, updated_at: now },
          });
          releasedEarningsCount++;

          await (tx as any).partner_earning_events.create({
            data: {
              id: crypto.randomUUID(),
              earning_id: e.id,
              partner_id: payout.partner_id,
              event_type: 'payout_released',
              amount_paise: BigInt(e.earned_amount_paise),
              balance_bucket: 'available',
              balance_after_paise: BigInt(e.earned_amount_paise),
              idempotency_key: RefundReversalService.deriveBoundedKey('rel', `rel_${payout.id}_${e.id}`),
              reason: `Released back to available after payout ${payout.id} failed`,
              actor_id: input.actorId || null,
              metadata: { payoutId: payout.id },
              created_at: now,
            },
          });
        }
      }

      if (reservedAllocs.length > 0) {
        await (tx as any).partner_payout_clawback_allocations.updateMany({
          where: { payout_id: payout.id, status: 'reserved' },
          data: { status: 'released', released_at: now, updated_at: now },
        });
        releasedAllocationsCount = reservedAllocs.length;
      }

      await (tx as any).partner_payout_audit_logs.create({
        data: {
          id: crypto.randomUUID(),
          payout_id: payout.id,
          partner_id: payout.partner_id,
          actor_id: input.actorId || null,
          actor_role: input.actorRole || 'system',
          action: 'payout_failed',
          from_status: 'processing',
          to_status: 'failed',
          reason: failReason,
          metadata: { voidedReversalsCount, releasedAllocationsCount, releasedEarningsCount, reversedEarningsCount },
          created_at: now,
        },
      });
    }

    return {
      payoutId: payout.id,
      partnerId: payout.partner_id,
      status: 'failed',
      settledAllocationsCount,
      releasedAllocationsCount,
      voidedReversalsCount,
      releasedEarningsCount,
      reversedEarningsCount,
      paidEarningsCount,
    };
  }

  // ===========================================================================
  // LOCKING & DATA ACCESS HELPERS (STRICT MONOTONIC LOCK ORDER)
  // ===========================================================================

  private static deriveBoundedKey(prefix: string, rawKey: string, maxLen = 64): string {
    if (rawKey.length <= maxLen) return rawKey;
    const hashLen = maxLen - prefix.length - 1;
    const digest = crypto.createHash('sha256').update(rawKey).digest('hex').slice(0, hashLen);
    return `${prefix}_${digest}`;
  }

  private static async lockPartnerL1(partnerId: string, tx: any | null): Promise<void> {
    RefundReversalService.emitLockOrder('L1', partnerId);
    if (RefundReversalService.mockStoreOverride) return;
    await (tx as any).$queryRaw`SELECT id FROM public.partners WHERE id = ${partnerId}::uuid FOR UPDATE`;
  }

  private static async lockCandidatePayoutsL2(
    partnerId: string,
    prePayoutId: string | null,
    tx: any | null
  ): Promise<any[]> {
    RefundReversalService.emitLockOrder('L2', prePayoutId || partnerId);
    if (RefundReversalService.mockStoreOverride) {
      const candidates: any[] = [];
      for (const p of RefundReversalService.mockStoreOverride.payouts.values()) {
        if (
          p.partner_id === partnerId &&
          (p.id === prePayoutId ||
            p.status === 'requested' ||
            p.status === 'pending' ||
            p.status === 'approved' ||
            p.status === 'processing')
        ) {
          candidates.push(p);
        }
      }
      candidates.sort(
        (a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );
      return candidates;
    }

    return await (tx as any).$queryRaw`
      SELECT * FROM public.partner_payouts
      WHERE partner_id = ${partnerId}::uuid
        AND (
          (${prePayoutId}::uuid IS NOT NULL AND id = ${prePayoutId}::uuid)
          OR status IN ('requested', 'pending', 'approved', 'processing')
        )
      ORDER BY created_at ASC, id ASC
      FOR UPDATE
    `;
  }

  private static async lockTargetAndPayoutEarningsL3(
    partnerId: string,
    earningId: string,
    payoutId: string | null,
    tx: any | null
  ): Promise<any[]> {
    RefundReversalService.emitLockOrder('L3', payoutId ? `payout:${payoutId}` : earningId);
    if (RefundReversalService.mockStoreOverride) {
      const list: any[] = [];
      for (const e of RefundReversalService.mockStoreOverride.earnings.values()) {
        if (
          e.partner_id === partnerId &&
          (e.id === earningId || (payoutId !== null && e.payout_id === payoutId))
        ) {
          list.push(e);
        }
      }
      list.sort(
        (a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );
      return list;
    }

    return await (tx as any).$queryRaw`
      SELECT * FROM public.partner_earnings
      WHERE partner_id = ${partnerId}::uuid
        AND (
          id = ${earningId}::uuid
          OR (${payoutId}::uuid IS NOT NULL AND payout_id = ${payoutId}::uuid)
        )
      ORDER BY created_at ASC, id ASC
      FOR UPDATE
    `;
  }

  private static async lockPayoutL2(payoutId: string, tx: any | null): Promise<any | null> {
    RefundReversalService.emitLockOrder('L2', payoutId);
    if (RefundReversalService.mockStoreOverride) {
      return RefundReversalService.mockStoreOverride.payouts.get(payoutId) || null;
    }
    const rows: any[] = await (tx as any).$queryRaw`
      SELECT * FROM public.partner_payouts WHERE id = ${payoutId}::uuid FOR UPDATE
    `;
    return rows[0] || null;
  }

  private static async lockPayoutEarningsL3(payoutId: string, tx: any | null): Promise<any[]> {
    RefundReversalService.emitLockOrder('L3', `payout:${payoutId}`);
    if (RefundReversalService.mockStoreOverride) {
      const list: any[] = [];
      for (const e of RefundReversalService.mockStoreOverride.earnings.values()) {
        if (e.payout_id === payoutId) list.push(e);
      }
      list.sort(
        (a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );
      return list;
    }
    return await (tx as any).$queryRaw`
      SELECT * FROM public.partner_earnings
      WHERE payout_id = ${payoutId}::uuid
      ORDER BY created_at ASC, id ASC
      FOR UPDATE
    `;
  }

  private static async lockReversalsForEarningsL4a(earningIds: string[], tx: any | null): Promise<any[]> {
    if (earningIds.length === 0) return [];
    RefundReversalService.emitLockOrder('L4a', `${earningIds.length}`);
    if (RefundReversalService.mockStoreOverride) {
      const idSet = new Set(earningIds);
      const list: any[] = [];
      for (const r of RefundReversalService.mockStoreOverride.reversals.values()) {
        if (idSet.has(r.earning_id)) list.push(r);
      }
      list.sort(
        (a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );
      return list;
    }
    return await (tx as any).$queryRaw`
      SELECT * FROM public.partner_commission_reversals
      WHERE earning_id = ANY(${earningIds}::uuid[])
      ORDER BY created_at ASC, id ASC
      FOR UPDATE
    `;
  }

  private static async lockPayoutAllocationsL4b(
    payoutId: string,
    status: string,
    tx: any | null
  ): Promise<any[]> {
    RefundReversalService.emitLockOrder('L4b', payoutId);
    if (RefundReversalService.mockStoreOverride) {
      const list: any[] = [];
      for (const a of RefundReversalService.mockStoreOverride.clawbackAllocations.values()) {
        if (a.payout_id === payoutId && a.status === status) list.push(a);
      }
      list.sort(
        (a, b) =>
          new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() ||
          String(a.id).localeCompare(String(b.id))
      );
      return list;
    }
    return await (tx as any).$queryRaw`
      SELECT * FROM public.partner_payout_clawback_allocations
      WHERE payout_id = ${payoutId}::uuid AND status = ${status}
      ORDER BY created_at ASC, id ASC
      FOR UPDATE
    `;
  }

  private static async findPaymentAttribution(paymentId: string, tx: any | null = null): Promise<any | null> {
    if (RefundReversalService.mockStoreOverride) {
      for (const attr of RefundReversalService.mockStoreOverride.attributions.values()) {
        if (attr.payment_id === paymentId) {
          return attr;
        }
      }
      return null;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_payment_attributions.findUnique({
      where: { payment_id: paymentId },
    });
  }

  private static async findPartnerEarningUnlocked(paymentId: string, tx: any | null = null): Promise<any | null> {
    if (RefundReversalService.mockStoreOverride) {
      for (const earning of RefundReversalService.mockStoreOverride.earnings.values()) {
        if (earning.payment_id === paymentId) {
          return { ...earning };
        }
      }
      return null;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_earnings.findFirst({
      where: { payment_id: paymentId },
    });
  }

  private static async findExistingReversal(
    idempotencyKey: string,
    tx: any | null = null
  ): Promise<PartnerCommissionReversalRecord | null> {
    if (RefundReversalService.mockStoreOverride) {
      for (const rev of RefundReversalService.mockStoreOverride.reversals.values()) {
        if (rev.idempotency_key === idempotencyKey) {
          return rev;
        }
      }
      return null;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_commission_reversals.findUnique({
      where: { idempotency_key: idempotencyKey },
    });
  }

  private static async saveReversalRecord(
    data: {
      earning_id: string;
      payment_id: string;
      refund_id: string | null;
      partner_id: string;
      reversal_type: string;
      reversed_commission_paise: bigint;
      status: string;
      idempotency_key: string;
      reason: string;
    },
    tx: any | null = null
  ): Promise<PartnerCommissionReversalRecord> {
    const record: PartnerCommissionReversalRecord = {
      id: crypto.randomUUID(),
      ...data,
      processed_at: new Date(),
      created_at: new Date(),
    };

    if (RefundReversalService.mockStoreOverride) {
      RefundReversalService.mockStoreOverride.reversals.set(record.id, record);
      return record;
    }

    const db = tx || getPrismaClient();
    return await (db as any).partner_commission_reversals.create({
      data: record,
    });
  }
}
