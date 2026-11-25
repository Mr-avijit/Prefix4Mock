// =============================================================================
// PREFIX4MOCK — PHASE 8: PAYMENT INTEGRATION READINESS ARCHITECTURE
// File: backend/src/services/payment-lifecycle.service.ts
// =============================================================================

import { PaymentState } from './payment-provider.interface';
import { getAdminClient } from '../config/supabase';
import { logger } from '../utils/logger';

export interface StateTransitionRecord {
  id: string;
  paymentId: string;
  fromStatus: PaymentState;
  toStatus: PaymentState;
  actorType: 'SYSTEM' | 'PROVIDER_WEBHOOK' | 'USER' | 'ADMIN' | 'SIMULATOR';
  actorId?: string;
  reason?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

export class PaymentLifecycleService {
  // Authoritative Transition Matrix
  private static readonly ALLOWED_TRANSITIONS: Record<PaymentState, PaymentState[]> = {
    CREATED: ['PENDING', 'CANCELLED', 'EXPIRED', 'FAILED'],
    PENDING: ['PROCESSING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED', 'EXPIRED'],
    PROCESSING: ['AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED', 'EXPIRED'],
    AUTHORIZED: ['CAPTURED', 'FAILED', 'CANCELLED', 'EXPIRED'],
    CAPTURED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED'],
    FAILED: [],              // Terminal
    CANCELLED: [],           // Terminal
    EXPIRED: [],             // Terminal
    REFUNDED: [],            // Terminal
    PARTIALLY_REFUNDED: ['REFUNDED'],
    DISPUTED: ['CAPTURED', 'REFUNDED']
  };

  private static readonly TERMINAL_STATES: Set<PaymentState> = new Set([
    'FAILED',
    'CANCELLED',
    'EXPIRED',
    'REFUNDED'
  ]);

  // In-memory audit trail fallback for tests and offline execution
  private static inMemoryTransitions = new Map<string, StateTransitionRecord[]>();
  private static inMemoryPaymentStates = new Map<string, PaymentState>();

  public static resetStore(): void {
    PaymentLifecycleService.inMemoryTransitions.clear();
    PaymentLifecycleService.inMemoryPaymentStates.clear();
  }

  public static isTerminal(state: PaymentState): boolean {
    return PaymentLifecycleService.TERMINAL_STATES.has(state);
  }

  public static isTransitionAllowed(fromState: PaymentState, toState: PaymentState): boolean {
    if (fromState === toState) {
      return true; // No-op idempotent transition
    }
    const allowed = PaymentLifecycleService.ALLOWED_TRANSITIONS[fromState] || [];
    return allowed.includes(toState);
  }

  /**
   * Set or seed in-memory state for deterministic unit testing
   */
  public static setPaymentState(paymentId: string, state: PaymentState): void {
    PaymentLifecycleService.inMemoryPaymentStates.set(paymentId, state);
  }

  public static getPaymentState(paymentId: string): PaymentState | undefined {
    return PaymentLifecycleService.inMemoryPaymentStates.get(paymentId);
  }

  /**
   * Executes an authoritative state transition with strict invariant validation and audit logging.
   */
  public static async transition(params: {
    paymentId: string;
    fromStatus?: PaymentState;
    toStatus: PaymentState;
    actorType: 'SYSTEM' | 'PROVIDER_WEBHOOK' | 'USER' | 'ADMIN' | 'SIMULATOR';
    actorId?: string;
    reason?: string;
    metadata?: Record<string, any>;
  }): Promise<{
    success: boolean;
    previousStatus: PaymentState;
    currentStatus: PaymentState;
    code?: string;
    message?: string;
    transitionRecord?: StateTransitionRecord;
  }> {
    const { paymentId, toStatus, actorType, actorId, reason, metadata } = params;

    // 1. Determine current state (from memory, parameter, or DB)
    let currentStatus = params.fromStatus || PaymentLifecycleService.inMemoryPaymentStates.get(paymentId);

    if (!currentStatus) {
      try {
        const supabase = getAdminClient();
        const { data: pRecord } = await supabase
          .from('payments')
          .select('status')
          .eq('id', paymentId)
          .maybeSingle();

        if (pRecord?.status) {
          currentStatus = pRecord.status.toUpperCase() as PaymentState;
        }
      } catch (err: any) {
        logger.warn(`[PaymentLifecycleService] DB status fetch error: ${err.message}`);
      }
    }

    // Default to CREATED if unrecorded
    if (!currentStatus) {
      currentStatus = 'CREATED';
    }

    // 2. Out-of-Order Webhook Protection:
    // If the payment is already CAPTURED, an incoming failure or pending event must NEVER
    // downgrade the payment status or corrupt active entitlements.
    if (currentStatus === 'CAPTURED' && (toStatus === 'FAILED' || toStatus === 'PENDING' || toStatus === 'PROCESSING')) {
      logger.warn(`[PaymentLifecycleService] Ignored out-of-order event: cannot transition CAPTURED to ${toStatus} for payment ${paymentId}`);
      return {
        success: false,
        previousStatus: currentStatus,
        currentStatus,
        code: 'OUT_OF_ORDER_EVENT_IGNORED',
        message: `Payment is already CAPTURED. Out-of-order ${toStatus} event was rejected.`
      };
    }

    // 3. Terminal State Invariant:
    // Terminal states cannot transition to CAPTURED or any other active state
    if (PaymentLifecycleService.isTerminal(currentStatus) && toStatus === 'CAPTURED') {
      return {
        success: false,
        previousStatus: currentStatus,
        currentStatus,
        code: 'TERMINAL_STATE_CANNOT_CAPTURE',
        message: `Cannot transition terminal state ${currentStatus} to CAPTURED.`
      };
    }

    // 4. Validate transition matrix
    if (!PaymentLifecycleService.isTransitionAllowed(currentStatus, toStatus)) {
      return {
        success: false,
        previousStatus: currentStatus,
        currentStatus,
        code: 'INVALID_STATE_TRANSITION',
        message: `Transition from ${currentStatus} to ${toStatus} is not permitted.`
      };
    }

    // If identical state, treat as idempotent success without duplicate transition log
    if (currentStatus === toStatus) {
      return {
        success: true,
        previousStatus: currentStatus,
        currentStatus
      };
    }

    // 5. Update State
    PaymentLifecycleService.inMemoryPaymentStates.set(paymentId, toStatus);

    // 6. Record Append-Only Transition Log
    const transitionRecord: StateTransitionRecord = {
      id: `trans_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      paymentId,
      fromStatus: currentStatus,
      toStatus,
      actorType,
      actorId,
      reason,
      metadata: metadata ? PaymentLifecycleService.sanitizeMetadata(metadata) : undefined,
      createdAt: new Date()
    };

    const existingList = PaymentLifecycleService.inMemoryTransitions.get(paymentId) || [];
    existingList.push(transitionRecord);
    PaymentLifecycleService.inMemoryTransitions.set(paymentId, existingList);

    // Attempt persistent DB log (non-blocking for sandbox / mock tests)
    try {
      const supabase = getAdminClient();
      await supabase.from('payment_state_transitions').insert({
        payment_id: paymentId,
        from_status: currentStatus,
        to_status: toStatus,
        actor_type: actorType,
        actor_id: actorId,
        reason,
        metadata: transitionRecord.metadata
      });

      // Update payments table status
      // Mapping 'CAPTURED' -> 'paid' for schema enum compatibility if required
      const dbStatus = toStatus === 'CAPTURED' ? 'paid' : toStatus.toLowerCase();
      await supabase.from('payments').update({ status: dbStatus }).eq('id', paymentId);
    } catch (err: any) {
      // In-memory state preserved even if DB write is deferred
      logger.warn(`[PaymentLifecycleService] Persistent transition log skipped: ${err.message}`);
    }

    return {
      success: true,
      previousStatus: currentStatus,
      currentStatus: toStatus,
      transitionRecord
    };
  }

  /**
   * Retrieves the full transition history for a given payment.
   */
  public static async getTransitions(paymentId: string): Promise<StateTransitionRecord[]> {
    const memoryRecords = PaymentLifecycleService.inMemoryTransitions.get(paymentId) || [];
    if (memoryRecords.length > 0) {
      return memoryRecords;
    }

    try {
      const supabase = getAdminClient();
      const { data } = await supabase
        .from('payment_state_transitions')
        .select('*')
        .eq('payment_id', paymentId)
        .order('created_at', { ascending: true });

      if (data && data.length > 0) {
        return data.map((d: any) => ({
          id: d.id,
          paymentId: d.payment_id,
          fromStatus: d.from_status,
          toStatus: d.to_status,
          actorType: d.actor_type,
          actorId: d.actor_id,
          reason: d.reason,
          metadata: d.metadata,
          createdAt: new Date(d.created_at)
        }));
      }
    } catch (err: any) {
      logger.warn(`[PaymentLifecycleService] DB getTransitions error: ${err.message}`);
    }

    return [];
  }

  /**
   * Redacts sensitive fields (PII, tokens, signatures, passwords) from audit metadata.
   */
  private static sanitizeMetadata(metadata: Record<string, any>): Record<string, any> {
    const sensitiveKeys = new Set([
      'signature',
      'secret',
      'password',
      'token',
      'key',
      'card_number',
      'cvv'
    ]);

    const sanitized: Record<string, any> = {};
    for (const [k, v] of Object.entries(metadata)) {
      if (sensitiveKeys.has(k.toLowerCase())) {
        sanitized[k] = '[REDACTED]';
      } else if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
        sanitized[k] = PaymentLifecycleService.sanitizeMetadata(v);
      } else {
        sanitized[k] = v;
      }
    }
    return sanitized;
  }
}
