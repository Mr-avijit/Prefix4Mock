// =============================================================================
// PREFIX4MOCK — PHASE 8: PAYMENT INTEGRATION READINESS ARCHITECTURE
// File: backend/src/services/payment-idempotency.service.ts
// =============================================================================

import crypto from 'crypto';
import { getAdminClient } from '../config/supabase';
import { logger } from '../utils/logger';

export interface IdempotencyRecord {
  id: string;
  idempotencyKey: string;
  resourceType: string;
  resourceId?: string;
  requestHash: string;
  responsePayload?: any;
  status: 'IN_PROGRESS' | 'RESOLVED' | 'FAILED';
  createdAt: Date;
  expiresAt: Date;
}

export interface ReserveKeyResult {
  canProceed: boolean;
  isDuplicate: boolean;
  isConcurrent: boolean;
  status: 'NEW' | 'IN_PROGRESS' | 'RESOLVED' | 'FAILED';
  cachedResponse?: any;
  code?: string;
  message?: string;
}

export class PaymentIdempotencyService {
  private static inMemoryKeys = new Map<string, IdempotencyRecord>();
  private static readonly DEFAULT_TTL_SECONDS = 86400; // 24 hours

  public static resetStore(): void {
    PaymentIdempotencyService.inMemoryKeys.clear();
  }

  /**
   * Generates a deterministic SHA-256 hash of a JSON payload.
   */
  public static computeHash(payload: any): string {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
    return crypto.createHash('sha256').update(serialized).digest('hex');
  }

  /**
   * Attempts to reserve an idempotency key before processing an order or webhook.
   */
  public static async reserve(params: {
    key: string;
    resourceType: string;
    payload: any;
    ttlSeconds?: number;
  }): Promise<ReserveKeyResult> {
    const { key, resourceType, payload, ttlSeconds = PaymentIdempotencyService.DEFAULT_TTL_SECONDS } = params;
    const requestHash = PaymentIdempotencyService.computeHash(payload);
    const now = new Date();

    // 1. Check in-memory store first
    let record = PaymentIdempotencyService.inMemoryKeys.get(key);

    // If not found in memory, check DB
    if (!record) {
      try {
        const supabase = getAdminClient();
        const { data } = await supabase
          .from('payment_idempotency_keys')
          .select('*')
          .eq('idempotency_key', key)
          .maybeSingle();

        if (data) {
          record = {
            id: data.id,
            idempotencyKey: data.idempotency_key,
            resourceType: data.resource_type,
            resourceId: data.resource_id,
            requestHash: data.request_hash,
            responsePayload: data.response_payload,
            status: data.status,
            createdAt: new Date(data.created_at),
            expiresAt: new Date(data.expires_at)
          };
          PaymentIdempotencyService.inMemoryKeys.set(key, record);
        }
      } catch (err: any) {
        logger.warn(`[PaymentIdempotencyService] DB reserve lookup error: ${err.message}`);
      }
    }

    // 2. Evaluate existing record
    if (record) {
      // Check for expiration
      if (record.expiresAt < now) {
        // Expired key: evict and proceed as new
        PaymentIdempotencyService.inMemoryKeys.delete(key);
      } else {
        // Enforce Payload Match: Same key cannot be reused with a different request payload
        if (record.requestHash !== requestHash) {
          return {
            canProceed: false,
            isDuplicate: false,
            isConcurrent: false,
            status: record.status,
            code: 'IDEMPOTENCY_KEY_MISMATCH',
            message: 'Idempotency key was previously used with a different request payload.'
          };
        }

        // Concurrent in-flight request
        if (record.status === 'IN_PROGRESS') {
          return {
            canProceed: false,
            isDuplicate: true,
            isConcurrent: true,
            status: 'IN_PROGRESS',
            code: 'CONCURRENT_REQUEST_IN_PROGRESS',
            message: 'A concurrent request with this idempotency key is currently being processed.'
          };
        }

        // Already successfully processed
        if (record.status === 'RESOLVED') {
          return {
            canProceed: false,
            isDuplicate: true,
            isConcurrent: false,
            status: 'RESOLVED',
            cachedResponse: record.responsePayload
          };
        }

        // Previously failed request allows retry if desired
        if (record.status === 'FAILED') {
          // Allow re-attempt by marking IN_PROGRESS
          record.status = 'IN_PROGRESS';
          record.createdAt = now;
          record.expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
          return {
            canProceed: true,
            isDuplicate: false,
            isConcurrent: false,
            status: 'NEW'
          };
        }
      }
    }

    // 3. Register new IN_PROGRESS key
    const newRecord: IdempotencyRecord = {
      id: `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      idempotencyKey: key,
      resourceType,
      requestHash,
      status: 'IN_PROGRESS',
      createdAt: now,
      expiresAt: new Date(now.getTime() + ttlSeconds * 1000)
    };

    PaymentIdempotencyService.inMemoryKeys.set(key, newRecord);

    try {
      const supabase = getAdminClient();
      await supabase.from('payment_idempotency_keys').insert({
        idempotency_key: key,
        resource_type: resourceType,
        request_hash: requestHash,
        status: 'IN_PROGRESS',
        expires_at: newRecord.expiresAt.toISOString()
      });
    } catch (err: any) {
      logger.warn(`[PaymentIdempotencyService] Persistent reserve insert skipped: ${err.message}`);
    }

    return {
      canProceed: true,
      isDuplicate: false,
      isConcurrent: false,
      status: 'NEW'
    };
  }

  /**
   * Resolves an idempotency key with its final response payload and resource ID.
   */
  public static async resolve(key: string, responsePayload: any, resourceId?: string): Promise<void> {
    const record = PaymentIdempotencyService.inMemoryKeys.get(key);
    if (record) {
      record.status = 'RESOLVED';
      record.responsePayload = responsePayload;
      if (resourceId) record.resourceId = resourceId;
    }

    try {
      const supabase = getAdminClient();
      await supabase
        .from('payment_idempotency_keys')
        .update({
          status: 'RESOLVED',
          response_payload: responsePayload,
          resource_id: resourceId
        })
        .eq('idempotency_key', key);
    } catch (err: any) {
      logger.warn(`[PaymentIdempotencyService] Persistent resolve error: ${err.message}`);
    }
  }

  /**
   * Marks an idempotency key as FAILED or clears it to allow retries.
   */
  public static async fail(key: string, errorResponse?: any): Promise<void> {
    const record = PaymentIdempotencyService.inMemoryKeys.get(key);
    if (record) {
      record.status = 'FAILED';
      record.responsePayload = errorResponse;
    }

    try {
      const supabase = getAdminClient();
      await supabase
        .from('payment_idempotency_keys')
        .update({
          status: 'FAILED',
          response_payload: errorResponse
        })
        .eq('idempotency_key', key);
    } catch (err: any) {
      logger.warn(`[PaymentIdempotencyService] Persistent fail error: ${err.message}`);
    }
  }
}
