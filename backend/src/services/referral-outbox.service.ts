// backend/src/services/referral-outbox.service.ts
import crypto from 'crypto';
import { getPrismaClient } from '../config/prisma';
import { logger } from '../utils/logger';
import { ReferralService } from './referral.service';

// =============================================================================
// ERROR HIERARCHY
// =============================================================================

export class ReferralOutboxError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(message: string, statusCode = 400, code = 'REFERRAL_OUTBOX_ERROR') {
    super(message);
    this.name = 'ReferralOutboxError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export type OutboxStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'dead_letter';

export interface EnqueueSignupAttributionInput {
  userId: string;
  referralCode: string;
  visitorSessionId?: string | null;
  captureChannel?: string;
  metadata?: Record<string, any>;
}

export interface AttributionOutboxRecord {
  id: string;
  user_id: string;
  referral_code: string;
  visitor_session_id: string | null;
  capture_channel: string;
  metadata: Record<string, any>;
  status: OutboxStatus;
  attempts: number;
  last_error: string | null;
  processed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface OutboxProcessingSummary {
  processed: number;
  succeeded: number;
  failed: number;
  deadLettered: number;
}

// =============================================================================
// SERVICE IMPLEMENTATION
// =============================================================================

export class ReferralOutboxService {
  private static readonly MAX_ATTEMPTS = 3;

  /**
   * Mock Store Override for testing and unapplied migration environments
   */
  private static mockStoreOverride: Map<string, AttributionOutboxRecord> | null = null;

  public static setMockStoreOverride(enabled: boolean): void {
    if (enabled) {
      ReferralOutboxService.mockStoreOverride = new Map();
    } else {
      ReferralOutboxService.mockStoreOverride = null;
    }
  }

  public static getMockStore(): Map<string, AttributionOutboxRecord> | null {
    return ReferralOutboxService.mockStoreOverride;
  }

  /**
   * Enqueues a signup referral attribution request into the outbox.
   * If a record already exists for the user_id, it safely returns the existing entry (idempotent).
   */
  public static async enqueueSignupAttribution(
    input: EnqueueSignupAttributionInput
  ): Promise<AttributionOutboxRecord> {
    const normalizedCode = input.referralCode.trim().toUpperCase();

    if (ReferralOutboxService.mockStoreOverride) {
      for (const record of ReferralOutboxService.mockStoreOverride.values()) {
        if (record.user_id === input.userId) {
          logger.info(`[ReferralOutboxService] Outbox entry already exists for user ${input.userId}`);
          return record;
        }
      }

      const newRecord: AttributionOutboxRecord = {
        id: crypto.randomUUID(),
        user_id: input.userId,
        referral_code: normalizedCode,
        visitor_session_id: input.visitorSessionId || null,
        capture_channel: input.captureChannel || 'registration_param',
        metadata: input.metadata || {},
        status: 'pending',
        attempts: 0,
        last_error: null,
        processed_at: null,
        created_at: new Date(),
        updated_at: new Date(),
      };

      ReferralOutboxService.mockStoreOverride.set(newRecord.id, newRecord);
      return newRecord;
    }

    try {
      const prisma = getPrismaClient();

      // Check existing
      const existing = await (prisma as any).attribution_outbox.findUnique({
        where: { user_id: input.userId },
      });
      if (existing) {
        return existing;
      }

      return await (prisma as any).attribution_outbox.create({
        data: {
          user_id: input.userId,
          referral_code: normalizedCode,
          visitor_session_id: input.visitorSessionId || null,
          capture_channel: input.captureChannel || 'registration_param',
          metadata: input.metadata || {},
          status: 'pending',
          attempts: 0,
        },
      });
    } catch (err: any) {
      // Table may not exist yet if migration 0066 is unapplied
      logger.warn('[ReferralOutboxService] enqueueSignupAttribution fallback:', err?.message);
      return {
        id: crypto.randomUUID(),
        user_id: input.userId,
        referral_code: normalizedCode,
        visitor_session_id: input.visitorSessionId || null,
        capture_channel: input.captureChannel || 'registration_param',
        metadata: input.metadata || {},
        status: 'pending',
        attempts: 0,
        last_error: null,
        processed_at: null,
        created_at: new Date(),
        updated_at: new Date(),
      };
    }
  }

  /**
   * Processes a batch of pending or retryable failed outbox items.
   * Decoupled, non-blocking, and idempotent.
   */
  public static async processOutboxQueue(limit = 50): Promise<OutboxProcessingSummary> {
    const summary: OutboxProcessingSummary = {
      processed: 0,
      succeeded: 0,
      failed: 0,
      deadLettered: 0,
    };

    const pendingItems = await ReferralOutboxService.fetchEligibleItems(limit);

    for (const item of pendingItems) {
      summary.processed++;
      try {
        // Attempt attribution processing via ReferralService
        await ReferralService.recordSignupAttribution({
          referredUserId: item.user_id,
          referralCode: item.referral_code,
          visitorSessionId: item.visitor_session_id || undefined,
          captureChannel: (item.capture_channel as any) || 'registration_param',
          metadata: {
            ...item.metadata,
            outboxId: item.id,
            retryAttempt: item.attempts + 1,
          },
        });

        // Mark as completed
        await ReferralOutboxService.updateStatus(item.id, 'completed', {
          processed_at: new Date(),
          last_error: null,
        });
        summary.succeeded++;
      } catch (err: any) {
        const nextAttempts = item.attempts + 1;
        const isDeadLetter = nextAttempts >= ReferralOutboxService.MAX_ATTEMPTS;
        const newStatus: OutboxStatus = isDeadLetter ? 'dead_letter' : 'failed';

        // Exponential backoff: 2^(attempts) minutes (e.g. 1m, 2m, 4m), max 60 minutes
        const backoffMinutes = Math.min(60, Math.pow(2, item.attempts));
        const nextRetryAt = new Date(Date.now() + backoffMinutes * 60 * 1000);

        await ReferralOutboxService.updateStatus(item.id, newStatus, {
          attempts: nextAttempts,
          last_error: err?.message || String(err),
          metadata: {
            ...item.metadata,
            nextRetryAt: nextRetryAt.toISOString(),
            lastFailureAt: new Date().toISOString(),
          },
        });

        if (isDeadLetter) {
          summary.deadLettered++;
          logger.error(`[ReferralOutboxService] Item ${item.id} moved to dead_letter after ${nextAttempts} attempts:`, err);
        } else {
          summary.failed++;
          logger.warn(`[ReferralOutboxService] Item ${item.id} attempt ${nextAttempts} failed:`, err?.message);
        }
      }
    }

    return summary;
  }

  /**
   * Retrieves the current outbox status for a given user.
   */
  public static async getOutboxStatus(userId: string): Promise<AttributionOutboxRecord | null> {
    if (ReferralOutboxService.mockStoreOverride) {
      for (const record of ReferralOutboxService.mockStoreOverride.values()) {
        if (record.user_id === userId) {
          return record;
        }
      }
      return null;
    }

    try {
      const prisma = getPrismaClient();
      return await (prisma as any).attribution_outbox.findUnique({
        where: { user_id: userId },
      });
    } catch (err: any) {
      logger.info('[ReferralOutboxService] getOutboxStatus fallback:', err?.message);
      return null;
    }
  }

  /**
   * Retrieves summary counts for the outbox queue across all statuses.
   */
  public static async getOutboxMetrics(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    dead_letter: number;
    total: number;
  }> {
    const counts = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      dead_letter: 0,
      total: 0,
    };

    if (ReferralOutboxService.mockStoreOverride) {
      for (const record of ReferralOutboxService.mockStoreOverride.values()) {
        counts.total++;
        if (record.status in counts) {
          (counts as any)[record.status]++;
        }
      }
      return counts;
    }

    try {
      const prisma = getPrismaClient();
      const rows = await (prisma as any).attribution_outbox.groupBy({
        by: ['status'],
        _count: { status: true },
      });

      for (const r of rows) {
        const count = r._count?.status || 0;
        counts.total += count;
        if (r.status in counts) {
          (counts as any)[r.status] = count;
        }
      }
      return counts;
    } catch (err: any) {
      logger.info('[ReferralOutboxService] getOutboxMetrics fallback:', err?.message);
      return counts;
    }
  }

  // ===========================================================================
  // PRIVATE HELPERS
  // ===========================================================================

  private static async fetchEligibleItems(limit: number): Promise<AttributionOutboxRecord[]> {
    const now = Date.now();
    if (ReferralOutboxService.mockStoreOverride) {
      const results: AttributionOutboxRecord[] = [];
      for (const record of ReferralOutboxService.mockStoreOverride.values()) {
        if ((record.status === 'pending' || record.status === 'failed') && record.attempts < ReferralOutboxService.MAX_ATTEMPTS) {
          const nextRetryAt = record.metadata?.nextRetryAt ? new Date(record.metadata.nextRetryAt).getTime() : 0;
          if (record.status === 'failed' && now < nextRetryAt) {
            continue; // Exponential backoff in effect
          }
          results.push(record);
          if (results.length >= limit) break;
        }
      }
      return results;
    }

    try {
      const prisma = getPrismaClient();
      return await (prisma as any).attribution_outbox.findMany({
        where: {
          status: { in: ['pending', 'failed'] },
          attempts: { lt: ReferralOutboxService.MAX_ATTEMPTS },
        },
        orderBy: { created_at: 'asc' },
        take: limit,
      });
    } catch (err: any) {
      logger.info('[ReferralOutboxService] fetchEligibleItems fallback:', err?.message);
      return [];
    }
  }

  private static async updateStatus(
    id: string,
    status: OutboxStatus,
    patch: Partial<AttributionOutboxRecord>
  ): Promise<void> {
    if (ReferralOutboxService.mockStoreOverride) {
      const record = ReferralOutboxService.mockStoreOverride.get(id);
      if (record) {
        Object.assign(record, {
          ...patch,
          status,
          updated_at: new Date(),
        });
      }
      return;
    }

    try {
      const prisma = getPrismaClient();
      await (prisma as any).attribution_outbox.update({
        where: { id },
        data: {
          ...patch,
          status,
          updated_at: new Date(),
        },
      });
    } catch (err: any) {
      logger.info('[ReferralOutboxService] updateStatus fallback:', err?.message);
    }
  }
}
