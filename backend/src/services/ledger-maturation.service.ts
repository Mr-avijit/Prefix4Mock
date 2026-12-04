// backend/src/services/ledger-maturation.service.ts
import crypto from 'crypto';
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { MathGuard } from './mathguard.service';

// =============================================================================
// ERROR HIERARCHY
// =============================================================================

export class LedgerMaturationError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(message: string, statusCode = 400, code = 'LEDGER_MATURATION_ERROR') {
    super(message);
    this.name = 'LedgerMaturationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class EarningNotEligibleError extends LedgerMaturationError {
  constructor(earningId: string, reason: string) {
    super(`Earning '${earningId}' is not eligible for maturation: ${reason}`, 422, 'EARNING_NOT_ELIGIBLE');
    this.name = 'EarningNotEligibleError';
  }
}

export class MaturationConflictError extends LedgerMaturationError {
  constructor(earningId: string) {
    super(`Earning '${earningId}' has already been matured or has a pending event conflict.`, 409, 'MATURATION_CONFLICT');
    this.name = 'MaturationConflictError';
  }
}

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export interface MaturationBatchResult {
  processed: number;
  matured: number;
  skipped: number;
  failed: number;
  details: {
    earningId: string;
    status: 'matured' | 'skipped' | 'failed';
    amountPaise?: string;
    reason?: string;
  }[];
}

export interface EarningMaturationCandidate {
  id: string;
  partner_id: string;
  payment_id: string;
  user_id: string;
  earned_amount_paise: bigint;
  status: string;
  available_at: Date;
  policy_approval_status?: string;
  partner_status?: string;
  has_reversal?: boolean;
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class LedgerMaturationService {
  /**
   * Mock Store Override for testing and unapplied migration environments
   */
  private static mockStoreOverride: {
    earnings: Map<string, any>;
    earningEvents: Map<string, any>;
    attributions: Map<string, any>;
    reversals: Map<string, any>;
    partners: Map<string, any>;
  } | null = null;

  public static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      LedgerMaturationService.mockStoreOverride = {
        earnings: new Map(),
        earningEvents: new Map(),
        attributions: new Map(),
        reversals: new Map(),
        partners: new Map(),
      };
    } else {
      LedgerMaturationService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): typeof LedgerMaturationService.mockStoreOverride {
    return LedgerMaturationService.mockStoreOverride;
  }

  /**
   * Processes a single earning maturation with strict eligibility, policy gate,
   * MathGuard validation, and database-backed idempotency.
   */
  public static async matureSingleEarning(earningId: string): Promise<{
    matured: boolean;
    earningId: string;
    amountPaise: bigint;
    reason: string;
  }> {
    if (LedgerMaturationService.mockStoreOverride) {
      return LedgerMaturationService.evaluateAndMature(null, earningId);
    }

    const prisma = getPrismaClient();
    try {
      return await (prisma as any).$transaction(
        async (tx: any) => LedgerMaturationService.evaluateAndMature(tx, earningId),
        { maxWait: 10000, timeout: 20000 }
      );
    } catch (err: any) {
      if (err instanceof LedgerMaturationError) throw err;
      logger.error(`[LedgerMaturationService] matureSingleEarning(${earningId}) transaction error:`, err?.message || err);
      throw new LedgerMaturationError(
        `Failed to mature earning '${earningId}': ${err?.message || String(err)}`,
        500,
        'MATURATION_TRANSACTION_FAILED'
      );
    }
  }

  private static async evaluateAndMature(
    tx: any | null,
    earningId: string
  ): Promise<{
    matured: boolean;
    earningId: string;
    amountPaise: bigint;
    reason: string;
  }> {
    const candidate = await LedgerMaturationService.fetchAndLockEarningCandidate(tx, earningId);
    if (!candidate) {
      throw new LedgerMaturationError(`Earning '${earningId}' not found.`, 404, 'EARNING_NOT_FOUND');
    }

    // Re-checked AFTER acquiring L1 (partners) -> L3 (partner_earnings) row locks:
    // 1a. Must strictly be 'pending'; reversed/cancelled/reserved/paid earnings can NEVER resurrect
    if (candidate.status !== 'pending') {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning status is '${candidate.status}', only 'pending' earnings can mature.`,
      };
    }

    // 1b. Holding period check
    const now = new Date();
    if (new Date(candidate.available_at).getTime() > now.getTime()) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Holding period has not elapsed yet. Available at: ${new Date(candidate.available_at).toISOString()}.`,
      };
    }

    // 1c. Strict Business Policy Gate
    if (candidate.policy_approval_status !== 'approved') {
      return {
        matured: false,
        earningId,
        amountPaise: 0n,
        reason: `Commission policy is '${candidate.policy_approval_status || 'unapproved'}'. Unapproved policies cannot mature into active balance.`,
      };
    }

    // 1d. Refund Reversal Check (locked check prevents maturing alongside concurrent reversal)
    if (candidate.has_reversal) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning has an active refund reversal or cancellation record.`,
      };
    }

    // 1e. Partner Status Eligibility Check (verified under L1 FOR UPDATE lock)
    if (candidate.partner_status && candidate.partner_status !== 'active') {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Partner status is '${candidate.partner_status}'. Partner must be active to mature earnings.`,
      };
    }

    MathGuard.validatePositivePaise(candidate.earned_amount_paise, 'earned_amount_paise');

    // 2. Idempotency Check inside transaction
    const idempotencyKey = `mature_${candidate.id}`;
    const alreadyMatured = await LedgerMaturationService.checkIdempotency(idempotencyKey, tx);
    if (alreadyMatured) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning already has an existing matured ledger event (Idempotency key: ${idempotencyKey}).`,
      };
    }

    // 3. Guarded transition + append-only event inside same TX
    const transitioned = await LedgerMaturationService.executeMaturationTransition(candidate, idempotencyKey, tx);
    if (!transitioned) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning '${earningId}' status changed concurrently before maturation completed.`,
      };
    }

    logger.info(
      `[LedgerMaturationService] Earning ${earningId} successfully matured for partner ${candidate.partner_id}: ${candidate.earned_amount_paise} paise`
    );

    return {
      matured: true,
      earningId,
      amountPaise: candidate.earned_amount_paise,
      reason: 'Holding period elapsed and policy approved. Successfully matured into available balance.',
    };
  }

  /**
   * Batch processing of candidate earnings with bounded batch size,
   * safe failure isolation, and detailed summary metrics.
   */
  public static async processMaturationBatch(limit = 50): Promise<MaturationBatchResult> {
    const summary: MaturationBatchResult = {
      processed: 0,
      matured: 0,
      skipped: 0,
      failed: 0,
      details: [],
    };

    const candidates = await LedgerMaturationService.fetchPendingDueCandidates(limit);

    for (const candidate of candidates) {
      summary.processed++;
      try {
        const result = await LedgerMaturationService.matureSingleEarning(candidate.id);
        if (result.matured) {
          summary.matured++;
          summary.details.push({
            earningId: candidate.id,
            status: 'matured',
            amountPaise: result.amountPaise.toString(),
            reason: result.reason,
          });
        } else {
          summary.skipped++;
          summary.details.push({
            earningId: candidate.id,
            status: 'skipped',
            amountPaise: result.amountPaise.toString(),
            reason: result.reason,
          });
        }
      } catch (err: any) {
        summary.failed++;
        summary.details.push({
          earningId: candidate.id,
          status: 'failed',
          reason: err?.message || String(err),
        });
        logger.error(`[LedgerMaturationService] Error maturing earning ${candidate.id}:`, err?.message || err);
      }
    }

    return summary;
  }

  // ===========================================================================
  // DATA ACCESS & PERSISTENCE HELPERS
  // ===========================================================================

  private static async fetchAndLockEarningCandidate(
    tx: any | null,
    earningId: string
  ): Promise<EarningMaturationCandidate | null> {
    if (LedgerMaturationService.mockStoreOverride) {
      const earning = LedgerMaturationService.mockStoreOverride.earnings.get(earningId);
      if (!earning) return null;

      let policyStatus = 'unapproved';
      for (const attr of LedgerMaturationService.mockStoreOverride.attributions.values()) {
        if (attr.payment_id === earning.payment_id) {
          policyStatus = attr.policy_approval_status;
          break;
        }
      }

      const partner = LedgerMaturationService.mockStoreOverride.partners.get(earning.partner_id);
      const partnerStatus = partner?.status || 'active';

      let hasReversal = false;
      for (const rev of LedgerMaturationService.mockStoreOverride.reversals.values()) {
        if (rev.earning_id === earningId && rev.status !== 'clawback_voided') {
          hasReversal = true;
          break;
        }
      }

      return {
        id: earning.id,
        partner_id: earning.partner_id,
        payment_id: earning.payment_id,
        user_id: earning.user_id,
        earned_amount_paise: BigInt(earning.earned_amount_paise),
        status: earning.status,
        available_at: new Date(earning.available_at),
        policy_approval_status: policyStatus,
        partner_status: partnerStatus,
        has_reversal: hasReversal,
      };
    }

    // Lookup partner_id first so lock acquisition strictly follows L1 (partners) -> L3 (partner_earnings)
    const preRows: any[] = await (tx as any).$queryRaw`
      SELECT partner_id FROM public.partner_earnings WHERE id = ${earningId}::uuid
    `;
    const partnerId = preRows[0]?.partner_id;
    if (!partnerId) return null;

    // L1 lock: partners
    const partnerRows: any[] = await (tx as any).$queryRaw`
      SELECT id, status FROM public.partners WHERE id = ${partnerId}::uuid FOR UPDATE
    `;
    const partnerRow = partnerRows[0];

    // L3 lock: partner_earnings
    const earningRows: any[] = await (tx as any).$queryRaw`
      SELECT id, partner_id, payment_id, user_id, earned_amount_paise, status, available_at
      FROM public.partner_earnings
      WHERE id = ${earningId}::uuid
      FOR UPDATE
    `;
    const earning = earningRows[0];
    if (!earning) return null;

    const attribution = await (tx as any).partner_payment_attributions.findUnique({
      where: { payment_id: earning.payment_id },
      select: { policy_approval_status: true },
    });

    const reversals: any[] = await (tx as any).$queryRaw`
      SELECT id, status FROM public.partner_commission_reversals
      WHERE earning_id = ${earningId}::uuid
        AND status <> 'clawback_voided'
      FOR UPDATE
    `;

    return {
      id: earning.id,
      partner_id: earning.partner_id,
      payment_id: earning.payment_id,
      user_id: earning.user_id,
      earned_amount_paise: BigInt(earning.earned_amount_paise),
      status: earning.status,
      available_at: new Date(earning.available_at),
      policy_approval_status: attribution?.policy_approval_status || 'unapproved',
      partner_status: partnerRow?.status || 'active',
      has_reversal: reversals.length > 0,
    };
  }

  private static async fetchPendingDueCandidates(
    limit: number
  ): Promise<EarningMaturationCandidate[]> {
    const now = new Date();

    if (LedgerMaturationService.mockStoreOverride) {
      const results: EarningMaturationCandidate[] = [];
      for (const earning of LedgerMaturationService.mockStoreOverride.earnings.values()) {
        if (earning.status === 'pending' && new Date(earning.available_at).getTime() <= now.getTime()) {
          const candidate = await LedgerMaturationService.fetchAndLockEarningCandidate(null, earning.id);
          if (candidate) {
            results.push(candidate);
            if (results.length >= limit) break;
          }
        }
      }
      return results;
    }

    const prisma = getPrismaClient();
    const rows = await (prisma as any).partner_earnings.findMany({
      where: {
        status: 'pending',
        available_at: { lte: now },
      },
      take: limit,
      orderBy: [{ available_at: 'asc' }, { id: 'asc' }],
    });

    return rows.map((r: any) => ({
      id: r.id,
      partner_id: r.partner_id,
      payment_id: r.payment_id,
      user_id: r.user_id,
      earned_amount_paise: BigInt(r.earned_amount_paise),
      status: r.status,
      available_at: new Date(r.available_at),
    }));
  }

  private static async checkIdempotency(
    idempotencyKey: string,
    tx: any | null = null
  ): Promise<boolean> {
    if (LedgerMaturationService.mockStoreOverride) {
      for (const event of LedgerMaturationService.mockStoreOverride.earningEvents.values()) {
        if (event.idempotency_key === idempotencyKey) {
          return true;
        }
      }
      return false;
    }

    const db = tx || getPrismaClient();
    const existing = await (db as any).partner_earning_events.findUnique({
      where: { idempotency_key: idempotencyKey },
      select: { id: true },
    });
    return !!existing;
  }

  private static async executeMaturationTransition(
    candidate: EarningMaturationCandidate,
    idempotencyKey: string,
    tx: any | null = null
  ): Promise<boolean> {
    const eventRecord = {
      id: crypto.randomUUID(),
      earning_id: candidate.id,
      partner_id: candidate.partner_id,
      event_type: 'matured',
      amount_paise: candidate.earned_amount_paise,
      balance_bucket: 'available',
      balance_after_paise: candidate.earned_amount_paise,
      idempotency_key: idempotencyKey,
      reason: 'Hold period elapsed. Matured to available balance.',
      actor_id: null,
      metadata: {
        maturedAt: new Date().toISOString(),
      },
      created_at: new Date(),
    };

    if (LedgerMaturationService.mockStoreOverride) {
      const earning = LedgerMaturationService.mockStoreOverride.earnings.get(candidate.id);
      if (!earning || earning.status !== 'pending') {
        return false;
      }
      earning.status = 'available';
      earning.updated_at = new Date();
      LedgerMaturationService.mockStoreOverride.earningEvents.set(eventRecord.id, eventRecord);
      return true;
    }

    const upd = await (tx as any).partner_earnings.updateMany({
      where: { id: candidate.id, status: 'pending' },
      data: { status: 'available', updated_at: new Date() },
    });
    if (upd.count !== 1) {
      return false;
    }

    await (tx as any).partner_earning_events.create({
      data: eventRecord,
    });
    return true;
  }
}
