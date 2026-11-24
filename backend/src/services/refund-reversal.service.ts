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
  refundId?: string | null;
  reason?: string;
}

export interface RefundReversalResult {
  reversed: boolean;
  earningId: string | null;
  partnerId: string | null;
  reversalType: 'full_refund' | 'partial_refund';
  reversedCommissionPaise: bigint;
  status: 'hold_reversed' | 'balance_debited' | 'clawback_liability_created' | 'unattributed' | 'already_reversed' | 'simulation_only';
  reason: string;
  idempotencyKey?: string;
  metadata?: Record<string, any>;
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
    attributions: Map<string, any>;
    earnings: Map<string, any>;
    earningEvents: Map<string, any>;
    reversals: Map<string, PartnerCommissionReversalRecord>;
  } | null = null;

  public static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      RefundReversalService.mockStoreOverride = {
        attributions: new Map(),
        earnings: new Map(),
        earningEvents: new Map(),
        reversals: new Map(),
      };
    } else {
      RefundReversalService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): typeof RefundReversalService.mockStoreOverride {
    return RefundReversalService.mockStoreOverride;
  }

  /**
   * Evaluates and records partner commission reversals triggered by confirmed refund events.
   * Enforces database idempotency, immutable audit trails, and strict policy gates for partial refunds.
   */
  public static async processRefundReversal(
    input: ProcessRefundReversalInput
  ): Promise<RefundReversalResult> {
    const { paymentId, razorpayRefundId, refundAmountPaise, isFullRefund, refundId, reason } = input;
    const reversalType = isFullRefund ? 'full_refund' : 'partial_refund';

    // 1. Identify Payment Attribution Snapshot
    const attribution = await RefundReversalService.findPaymentAttribution(paymentId);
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

    const partnerId = attribution.partner_id;

    // 2. Identify Candidate Partner Earning Record
    const earning = await RefundReversalService.findPartnerEarning(paymentId);
    const idempotencyKey = `rev_${earning ? earning.id : paymentId}_${razorpayRefundId}`;

    // 3. Idempotency Check: Has this refund reversal already been recorded?
    const existingReversal = await RefundReversalService.findExistingReversal(idempotencyKey);
    if (existingReversal) {
      logger.info(`[RefundReversalService] Refund reversal already processed for idempotency key ${idempotencyKey}`);
      return {
        reversed: true,
        earningId: existingReversal.earning_id,
        partnerId: existingReversal.partner_id,
        reversalType: existingReversal.reversal_type as any,
        reversedCommissionPaise: existingReversal.reversed_commission_paise,
        status: 'already_reversed',
        reason: 'Refund reversal was already executed previously (idempotent duplicate skipped).',
        idempotencyKey,
      };
    }

    // 4. STRICT BUSINESS POLICY GATE (When policy is unapproved or no active earning exists)
    if (!earning || attribution.policy_approval_status !== 'approved') {
      const unapprovedReason = `Commission policy '${attribution.policy_version}' is '${attribution.policy_approval_status}'. Refund recorded in reversal audit table with 0 paise debit; no active liability exists.`;

      const dummyEarningId = earning ? earning.id : crypto.randomUUID();
      const reversalRecord = await RefundReversalService.saveReversalRecord({
        earning_id: dummyEarningId,
        payment_id: paymentId,
        refund_id: refundId || null,
        partner_id: partnerId,
        reversal_type: reversalType,
        reversed_commission_paise: 0n,
        status: 'hold_reversed',
        idempotency_key: idempotencyKey,
        reason: `${reason || 'Customer refund'} | ${unapprovedReason}`,
      });

      return {
        reversed: true,
        earningId: dummyEarningId,
        partnerId,
        reversalType,
        reversedCommissionPaise: 0n,
        status: 'hold_reversed',
        reason: unapprovedReason,
        idempotencyKey,
      };
    }

    // 5. POLICY APPROVED: Earning exists and policy was approved
    const earningAmountPaise = BigInt(earning.earned_amount_paise);

    // 5a. PARTIAL REFUND HANDLING (Phase 13 Decision 12: Strictly Policy-Gated Simulation Only)
    if (!isFullRefund) {
      // Calculate simulated proportional deduction without modifying real ledger balance:
      // simulatedReversal = (earningAmountPaise * refundAmountPaise) / grossPaymentPaise
      const grossPaise = BigInt(attribution.gross_order_paise || 1n);
      const simulatedReversalPaise = grossPaise > 0n ? (earningAmountPaise * refundAmountPaise) / grossPaise : 0n;

      const partialReason = `Partial refund detected (₹${MathGuard.toINR(refundAmountPaise)}). Proportional partial refund commission policy is NOT approved. Recorded simulation snapshot only (simulated: ₹${MathGuard.toINR(simulatedReversalPaise)}); no balance debited.`;

      const reversalRecord = await RefundReversalService.saveReversalRecord({
        earning_id: earning.id,
        payment_id: paymentId,
        refund_id: refundId || null,
        partner_id: partnerId,
        reversal_type: 'partial_refund',
        reversed_commission_paise: 0n, // Zero live deduction
        status: 'hold_reversed',
        idempotency_key: idempotencyKey,
        reason: partialReason,
      });

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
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

    // 5b. FULL REFUND HANDLING
    if (earning.status === 'pending') {
      // Pending Earning Reversal:
      // Release pending hold without impacting available balance.
      await RefundReversalService.executeFullRefundPendingReversal({
        earning,
        paymentId,
        partnerId,
        refundId,
        idempotencyKey,
        reversalAmountPaise: earningAmountPaise,
        reason: reason || 'Customer full refund processed (pending earning hold reversed)',
      });

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalType: 'full_refund',
        reversedCommissionPaise: earningAmountPaise,
        status: 'hold_reversed',
        reason: 'Full refund processed. Pending earning reversed and prevented from maturing.',
        idempotencyKey,
      };
    } else if (earning.status === 'available') {
      // Available Earning Reversal:
      // Earning was already matured into available balance. Record balance debit event.
      await RefundReversalService.executeFullRefundAvailableReversal({
        earning,
        paymentId,
        partnerId,
        refundId,
        idempotencyKey,
        reversalAmountPaise: earningAmountPaise,
        reason: reason || 'Customer full refund processed (available earning debited)',
      });

      return {
        reversed: true,
        earningId: earning.id,
        partnerId,
        reversalType: 'full_refund',
        reversedCommissionPaise: earningAmountPaise,
        status: 'balance_debited',
        reason: 'Full refund processed. Available partner commission debited in append-only ledger.',
        idempotencyKey,
      };
    } else {
      // Already reversed or cancelled
      return {
        reversed: false,
        earningId: earning.id,
        partnerId,
        reversalType: 'full_refund',
        reversedCommissionPaise: 0n,
        status: 'already_reversed',
        reason: `Earning status is '${earning.status}'; no further reversal needed.`,
        idempotencyKey,
      };
    }
  }

  // ===========================================================================
  // DATA ACCESS & PERSISTENCE HELPERS
  // ===========================================================================

  private static async findPaymentAttribution(paymentId: string): Promise<any | null> {
    if (RefundReversalService.mockStoreOverride) {
      for (const attr of RefundReversalService.mockStoreOverride.attributions.values()) {
        if (attr.payment_id === paymentId) {
          return attr;
        }
      }
      return null;
    }

    try {
      const prisma = getPrismaClient();
      return await (prisma as any).partner_payment_attributions.findUnique({
        where: { payment_id: paymentId },
      });
    } catch (err: any) {
      logger.warn('[RefundReversalService] findPaymentAttribution unapplied fallback:', err?.message);
      return null;
    }
  }

  private static async findPartnerEarning(paymentId: string): Promise<any | null> {
    if (RefundReversalService.mockStoreOverride) {
      for (const earning of RefundReversalService.mockStoreOverride.earnings.values()) {
        if (earning.payment_id === paymentId) {
          return earning;
        }
      }
      return null;
    }

    try {
      const prisma = getPrismaClient();
      return await (prisma as any).partner_earnings.findFirst({
        where: { payment_id: paymentId },
      });
    } catch (err: any) {
      logger.warn('[RefundReversalService] findPartnerEarning unapplied fallback:', err?.message);
      return null;
    }
  }

  private static async findExistingReversal(idempotencyKey: string): Promise<PartnerCommissionReversalRecord | null> {
    if (RefundReversalService.mockStoreOverride) {
      for (const rev of RefundReversalService.mockStoreOverride.reversals.values()) {
        if (rev.idempotency_key === idempotencyKey) {
          return rev;
        }
      }
      return null;
    }

    try {
      const prisma = getPrismaClient();
      return await (prisma as any).partner_commission_reversals.findUnique({
        where: { idempotency_key: idempotencyKey },
      });
    } catch (err: any) {
      logger.warn('[RefundReversalService] findExistingReversal unapplied fallback:', err?.message);
      return null;
    }
  }

  private static async saveReversalRecord(data: {
    earning_id: string;
    payment_id: string;
    refund_id: string | null;
    partner_id: string;
    reversal_type: string;
    reversed_commission_paise: bigint;
    status: string;
    idempotency_key: string;
    reason: string;
  }): Promise<PartnerCommissionReversalRecord> {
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

    try {
      const prisma = getPrismaClient();
      return await (prisma as any).partner_commission_reversals.create({
        data: record,
      });
    } catch (err: any) {
      logger.warn('[RefundReversalService] saveReversalRecord unapplied fallback:', err?.message);
      return record;
    }
  }

  private static async executeFullRefundPendingReversal(params: {
    earning: any;
    paymentId: string;
    partnerId: string;
    refundId?: string | null;
    idempotencyKey: string;
    reversalAmountPaise: bigint;
    reason: string;
  }): Promise<void> {
    const eventRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      partner_id: params.partnerId,
      event_type: 'reversed_refund',
      amount_paise: params.reversalAmountPaise,
      balance_bucket: 'pending',
      balance_after_paise: 0n,
      idempotency_key: `event_${params.idempotencyKey}`,
      reason: params.reason,
      actor_id: null,
      metadata: {
        reversedAt: new Date().toISOString(),
        paymentId: params.paymentId,
      },
      created_at: new Date(),
    };

    const reversalRecord: PartnerCommissionReversalRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      payment_id: params.paymentId,
      refund_id: params.refundId || null,
      partner_id: params.partnerId,
      reversal_type: 'full_refund',
      reversed_commission_paise: params.reversalAmountPaise,
      status: 'hold_reversed',
      idempotency_key: params.idempotencyKey,
      reason: params.reason,
      processed_at: new Date(),
      created_at: new Date(),
    };

    if (RefundReversalService.mockStoreOverride) {
      const e = RefundReversalService.mockStoreOverride.earnings.get(params.earning.id);
      if (e) {
        e.status = 'reversed';
        e.updated_at = new Date();
      }
      RefundReversalService.mockStoreOverride.earningEvents.set(eventRecord.id, eventRecord);
      RefundReversalService.mockStoreOverride.reversals.set(reversalRecord.id, reversalRecord);
      return;
    }

    try {
      const prisma = getPrismaClient();
      await (prisma as any).$transaction([
        (prisma as any).partner_earnings.update({
          where: { id: params.earning.id },
          data: { status: 'reversed', updated_at: new Date() },
        }),
        (prisma as any).partner_earning_events.create({
          data: eventRecord,
        }),
        (prisma as any).partner_commission_reversals.create({
          data: reversalRecord,
        }),
      ]);
    } catch (err: any) {
      logger.error('[RefundReversalService] executeFullRefundPendingReversal error:', err?.message || err);
      throw new RefundReversalError(`Failed to persist pending refund reversal: ${err?.message || err}`);
    }
  }

  private static async executeFullRefundAvailableReversal(params: {
    earning: any;
    paymentId: string;
    partnerId: string;
    refundId?: string | null;
    idempotencyKey: string;
    reversalAmountPaise: bigint;
    reason: string;
  }): Promise<void> {
    const eventRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      partner_id: params.partnerId,
      event_type: 'reversed_refund',
      amount_paise: params.reversalAmountPaise,
      balance_bucket: 'available',
      balance_after_paise: 0n,
      idempotency_key: `event_${params.idempotencyKey}`,
      reason: params.reason,
      actor_id: null,
      metadata: {
        reversedAt: new Date().toISOString(),
        paymentId: params.paymentId,
      },
      created_at: new Date(),
    };

    const reversalRecord: PartnerCommissionReversalRecord = {
      id: crypto.randomUUID(),
      earning_id: params.earning.id,
      payment_id: params.paymentId,
      refund_id: params.refundId || null,
      partner_id: params.partnerId,
      reversal_type: 'full_refund',
      reversed_commission_paise: params.reversalAmountPaise,
      status: 'balance_debited',
      idempotency_key: params.idempotencyKey,
      reason: params.reason,
      processed_at: new Date(),
      created_at: new Date(),
    };

    if (RefundReversalService.mockStoreOverride) {
      const e = RefundReversalService.mockStoreOverride.earnings.get(params.earning.id);
      if (e) {
        e.status = 'reversed';
        e.updated_at = new Date();
      }
      RefundReversalService.mockStoreOverride.earningEvents.set(eventRecord.id, eventRecord);
      RefundReversalService.mockStoreOverride.reversals.set(reversalRecord.id, reversalRecord);
      return;
    }

    try {
      const prisma = getPrismaClient();
      await (prisma as any).$transaction([
        (prisma as any).partner_earnings.update({
          where: { id: params.earning.id },
          data: { status: 'reversed', updated_at: new Date() },
        }),
        (prisma as any).partner_earning_events.create({
          data: eventRecord,
        }),
        (prisma as any).partner_commission_reversals.create({
          data: reversalRecord,
        }),
      ]);
    } catch (err: any) {
      logger.error('[RefundReversalService] executeFullRefundAvailableReversal error:', err?.message || err);
      throw new RefundReversalError(`Failed to persist available refund reversal: ${err?.message || err}`);
    }
  }
}
