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
    const candidate = await LedgerMaturationService.fetchEarningCandidate(earningId);
    if (!candidate) {
      throw new LedgerMaturationError(`Earning '${earningId}' not found.`, 404, 'EARNING_NOT_FOUND');
    }

    // 1. Maturation Eligibility Checks
    // 1a. Must be in 'pending' status
    if (candidate.status !== 'pending') {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning status is '${candidate.status}', only 'pending' earnings can mature.`,
      };
    }

    // 1b. Holding period check (must be in the past)
    const now = new Date();
    if (new Date(candidate.available_at).getTime() > now.getTime()) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Holding period has not elapsed yet. Available at: ${new Date(candidate.available_at).toISOString()}.`,
      };
    }

    // 1c. STRICT BUSINESS POLICY GATE:
    // Earnings created under unapproved policies can NEVER transition into available balances!
    if (candidate.policy_approval_status !== 'approved') {
      return {
        matured: false,
        earningId,
        amountPaise: 0n,
        reason: `Commission policy is '${candidate.policy_approval_status || 'unapproved'}'. Unapproved policies cannot mature into active balance.`,
      };
    }

    // 1d. Refund Reversal Check: Has this earning been reversed or subject to clawback?
    if (candidate.has_reversal) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning has an active refund reversal or cancellation record.`,
      };
    }

    // 1e. Partner Status Eligibility Check
    if (candidate.partner_status && candidate.partner_status !== 'active') {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Partner status is '${candidate.partner_status}'. Partner must be active to mature earnings.`,
      };
    }

    // 1f. MathGuard Validation
    MathGuard.validatePositivePaise(candidate.earned_amount_paise, 'earned_amount_paise');

    // 2. Idempotency Check
    const idempotencyKey = `mature_${candidate.id}`;
    const alreadyMatured = await LedgerMaturationService.checkIdempotency(idempotencyKey);
    if (alreadyMatured) {
      return {
        matured: false,
        earningId,
        amountPaise: candidate.earned_amount_paise,
        reason: `Earning already has an existing matured ledger event (Idempotency key: ${idempotencyKey}).`,
      };
    }

    // 3. Perform Maturation:
    // Append 'matured' event to append-only ledger and transition earning to 'available'
    await LedgerMaturationService.executeMaturationTransition(candidate, idempotencyKey);

    logger.info(`[LedgerMaturationService] Earning ${earningId} successfully matured for partner ${candidate.partner_id}: ${candidate.earned_amount_paise} paise`);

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

  private static async fetchEarningCandidate(
    earningId: string
  ): Promise<EarningMaturationCandidate | null> {
    if (LedgerMaturationService.mockStoreOverride) {
      const earning = LedgerMaturationService.mockStoreOverride.earnings.get(earningId);
      if (!earning) return null;

      // Look up attribution
      let policyStatus = 'unapproved';
      for (const attr of LedgerMaturationService.mockStoreOverride.attributions.values()) {
        if (attr.payment_id === earning.payment_id) {
          policyStatus = attr.policy_approval_status;
          break;
        }
      }

      // Look up partner status
      const partner = LedgerMaturationService.mockStoreOverride.partners.get(earning.partner_id);
      const partnerStatus = partner?.status || 'active';

      // Look up reversals
      let hasReversal = false;
      for (const rev of LedgerMaturationService.mockStoreOverride.reversals.values()) {
        if (rev.earning_id === earningId) {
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

    try {
      const prisma = getPrismaClient();
      const earning = await (prisma as any).partner_earnings.findUnique({
        where: { id: earningId },
        include: {
          partners: true,
          payments: {
            include: {
              partner_payment_attributions: true,
            },
          },
          partner_commission_reversals: true,
        },
      });

      if (!earning) return null;

      const attribution = earning.payments?.partner_payment_attributions;
      const reversals = earning.partner_commission_reversals || [];

      return {
        id: earning.id,
        partner_id: earning.partner_id,
        payment_id: earning.payment_id,
        user_id: earning.user_id,
        earned_amount_paise: BigInt(earning.earned_amount_paise),
        status: earning.status,
        available_at: new Date(earning.available_at),
        policy_approval_status: attribution?.policy_approval_status || 'unapproved',
        partner_status: earning.partners?.status || 'active',
        has_reversal: reversals.length > 0,
      };
    } catch (err: any) {
      logger.warn('[LedgerMaturationService] fetchEarningCandidate unapplied fallback:', err?.message);
      return null;
    }
  }

  private static async fetchPendingDueCandidates(
    limit: number
  ): Promise<EarningMaturationCandidate[]> {
    const now = new Date();

    if (LedgerMaturationService.mockStoreOverride) {
      const results: EarningMaturationCandidate[] = [];
      for (const earning of LedgerMaturationService.mockStoreOverride.earnings.values()) {
        if (earning.status === 'pending' && new Date(earning.available_at).getTime() <= now.getTime()) {
          const candidate = await LedgerMaturationService.fetchEarningCandidate(earning.id);
          if (candidate) {
            results.push(candidate);
            if (results.length >= limit) break;
          }
        }
      }
      return results;
    }

    try {
      const prisma = getPrismaClient();
      const rows = await (prisma as any).partner_earnings.findMany({
        where: {
          status: 'pending',
          available_at: { lte: now },
        },
        take: limit,
        orderBy: { available_at: 'asc' },
      });

      const candidates: EarningMaturationCandidate[] = [];
      for (const r of rows) {
        const c = await LedgerMaturationService.fetchEarningCandidate(r.id);
        if (c) candidates.push(c);
      }
      return candidates;
    } catch (err: any) {
      logger.warn('[LedgerMaturationService] fetchPendingDueCandidates unapplied fallback:', err?.message);
      return [];
    }
  }

  private static async checkIdempotency(idempotencyKey: string): Promise<boolean> {
    if (LedgerMaturationService.mockStoreOverride) {
      for (const event of LedgerMaturationService.mockStoreOverride.earningEvents.values()) {
        if (event.idempotency_key === idempotencyKey) {
          return true;
        }
      }
      return false;
    }

    try {
      const prisma = getPrismaClient();
      const existing = await (prisma as any).partner_earning_events.findUnique({
        where: { idempotency_key: idempotencyKey },
      });
      return !!existing;
    } catch (err: any) {
      logger.warn('[LedgerMaturationService] checkIdempotency unapplied fallback:', err?.message);
      return false;
    }
  }

  private static async executeMaturationTransition(
    candidate: EarningMaturationCandidate,
    idempotencyKey: string
  ): Promise<void> {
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
      // Update earning
      const earning = LedgerMaturationService.mockStoreOverride.earnings.get(candidate.id);
      if (earning) {
        earning.status = 'available';
        earning.updated_at = new Date();
      }
      // Append event
      LedgerMaturationService.mockStoreOverride.earningEvents.set(eventRecord.id, eventRecord);
      return;
    }

    try {
      const prisma = getPrismaClient();
      await (prisma as any).$transaction([
        (prisma as any).partner_earnings.update({
          where: { id: candidate.id },
          data: { status: 'available', updated_at: new Date() },
        }),
        (prisma as any).partner_earning_events.create({
          data: eventRecord,
        }),
      ]);
    } catch (err: any) {
      logger.error('[LedgerMaturationService] executeMaturationTransition error:', err?.message || err);
      throw new LedgerMaturationError(`Failed to persist maturation transition: ${err?.message || err}`);
    }
  }
}
