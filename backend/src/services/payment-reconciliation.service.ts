// =============================================================================
// PREFIX4MOCK — PHASE 8: PAYMENT INTEGRATION READINESS ARCHITECTURE
// File: backend/src/services/payment-reconciliation.service.ts
// =============================================================================

import { getAdminClient } from '../config/supabase';
import { logger } from '../utils/logger';

export type DiscrepancyType =
  | 'AMOUNT_MISMATCH'
  | 'CURRENCY_MISMATCH'
  | 'ORPHAN_PAYMENT'
  | 'ORPHAN_ORDER'
  | 'STATUS_INCONSISTENCY'
  | 'SIMULATION_ANOMALY';

export interface ReconciliationFinding {
  id: string;
  discrepancyType: DiscrepancyType;
  orderId?: string;
  paymentId?: string;
  expectedState?: string;
  actualState?: string;
  details: Record<string, any>;
  detectedAt: Date;
  resolvedAt?: Date;
}

export class PaymentReconciliationService {
  private static inMemoryFindings: ReconciliationFinding[] = [];

  public static resetStore(): void {
    PaymentReconciliationService.inMemoryFindings = [];
  }

  /**
   * Reconciles a simulated or gateway payment against internal system records.
   * This is strictly a read-only audit engine and never executes live fund movements.
   */
  public static async reconcilePayment(params: {
    orderId?: string;
    paymentId?: string;
    expectedAmountPaise?: number;
    expectedCurrency?: string;
    gatewayOrder?: { id: string; amount: number; currency: string; status: string };
    gatewayPayment?: { id: string; order_id: string; amount: number; currency: string; status: string };
    dbPayment?: { id: string; gateway_order_id?: string; amount: number; currency: string; status: string };
    dbSubscription?: { id: string; status: string };
  }): Promise<{
    isConsistent: boolean;
    findings: ReconciliationFinding[];
  }> {
    const findings: ReconciliationFinding[] = [];
    const now = new Date();

    const {
      orderId,
      paymentId,
      expectedAmountPaise,
      expectedCurrency = 'INR',
      gatewayOrder,
      gatewayPayment,
      dbPayment,
      dbSubscription
    } = params;

    // 1. Currency Mismatch Check
    if (expectedCurrency && expectedCurrency !== 'INR') {
      findings.push({
        id: `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        discrepancyType: 'CURRENCY_MISMATCH',
        orderId,
        paymentId,
        expectedState: 'INR',
        actualState: expectedCurrency,
        details: { message: `Expected currency INR but received ${expectedCurrency}.` },
        detectedAt: now
      });
    }

    if (gatewayOrder?.currency && gatewayOrder.currency !== 'INR') {
      findings.push({
        id: `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        discrepancyType: 'CURRENCY_MISMATCH',
        orderId: gatewayOrder.id,
        paymentId,
        expectedState: 'INR',
        actualState: gatewayOrder.currency,
        details: { message: `Gateway order currency mismatch: ${gatewayOrder.currency}` },
        detectedAt: now
      });
    }

    // 2. Amount Mismatch Check
    if (expectedAmountPaise !== undefined && gatewayOrder?.amount !== undefined) {
      if (expectedAmountPaise !== gatewayOrder.amount) {
        findings.push({
          id: `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
          discrepancyType: 'AMOUNT_MISMATCH',
          orderId: orderId || gatewayOrder.id,
          paymentId,
          expectedState: `${expectedAmountPaise} paise`,
          actualState: `${gatewayOrder.amount} paise`,
          details: {
            differencePaise: gatewayOrder.amount - expectedAmountPaise,
            message: `Order amount ${gatewayOrder.amount} paise differs from expected ${expectedAmountPaise} paise.`
          },
          detectedAt: now
        });
      }
    }

    // 3. Orphan Payment Check: Payment exists in gateway but no DB record exists
    if (gatewayPayment && !dbPayment) {
      findings.push({
        id: `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        discrepancyType: 'ORPHAN_PAYMENT',
        orderId: gatewayPayment.order_id,
        paymentId: gatewayPayment.id,
        expectedState: 'RECORDED_IN_DATABASE',
        actualState: 'MISSING_IN_DATABASE',
        details: {
          gatewayPaymentStatus: gatewayPayment.status,
          amount: gatewayPayment.amount,
          message: 'Payment was captured or attempted in gateway without corresponding internal record.'
        },
        detectedAt: now
      });
    }

    // 4. Orphan Order Check: Order exists in gateway but no DB record exists
    if (gatewayOrder && !dbPayment && !dbSubscription) {
      findings.push({
        id: `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        discrepancyType: 'ORPHAN_ORDER',
        orderId: gatewayOrder.id,
        paymentId,
        expectedState: 'ASSOCIATED_WITH_SUBSCRIPTION',
        actualState: 'UNASSOCIATED',
        details: {
          gatewayOrderStatus: gatewayOrder.status,
          amount: gatewayOrder.amount,
          message: 'Gateway order was created without an associated internal subscription or payment intent.'
        },
        detectedAt: now
      });
    }

    // 5. Status Inconsistency Check
    if (gatewayPayment && dbPayment) {
      const isGatewayPaid = gatewayPayment.status === 'captured' || gatewayPayment.status === 'paid';
      const isDbPaid = dbPayment.status === 'paid' || dbPayment.status === 'captured';

      if (isGatewayPaid !== isDbPaid) {
        findings.push({
          id: `fnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
          discrepancyType: 'STATUS_INCONSISTENCY',
          orderId: orderId || dbPayment.gateway_order_id,
          paymentId: paymentId || dbPayment.id,
          expectedState: gatewayPayment.status,
          actualState: dbPayment.status,
          details: {
            gatewayStatus: gatewayPayment.status,
            dbStatus: dbPayment.status,
            message: `Gateway status (${gatewayPayment.status}) does not match internal database status (${dbPayment.status}).`
          },
          detectedAt: now
        });
      }
    }

    // Store findings
    for (const f of findings) {
      PaymentReconciliationService.inMemoryFindings.push(f);
      try {
        const supabase = getAdminClient();
        await supabase.from('payment_reconciliation_findings').insert({
          discrepancy_type: f.discrepancyType,
          order_id: f.orderId,
          payment_id: f.paymentId,
          expected_state: f.expectedState,
          actual_state: f.actualState,
          details: f.details
        });
      } catch (err: any) {
        logger.warn(`[PaymentReconciliationService] Persistent finding insert skipped: ${err.message}`);
      }
    }

    return {
      isConsistent: findings.length === 0,
      findings
    };
  }

  /**
   * Retrieves recorded reconciliation findings with optional filtering.
   */
  public static async listFindings(filters?: {
    discrepancyType?: DiscrepancyType;
    orderId?: string;
  }): Promise<ReconciliationFinding[]> {
    let result = [...PaymentReconciliationService.inMemoryFindings];

    if (filters?.discrepancyType) {
      result = result.filter(f => f.discrepancyType === filters.discrepancyType);
    }
    if (filters?.orderId) {
      result = result.filter(f => f.orderId === filters.orderId);
    }

    if (result.length > 0) {
      return result;
    }

    try {
      const supabase = getAdminClient();
      let query = supabase.from('payment_reconciliation_findings').select('*');
      if (filters?.discrepancyType) {
        query = query.eq('discrepancy_type', filters.discrepancyType);
      }
      if (filters?.orderId) {
        query = query.eq('order_id', filters.orderId);
      }
      const { data } = await query.order('detected_at', { ascending: false });
      if (data) {
        return data.map((d: any) => ({
          id: d.id,
          discrepancyType: d.discrepancy_type as DiscrepancyType,
          orderId: d.order_id,
          paymentId: d.payment_id,
          expectedState: d.expected_state,
          actualState: d.actual_state,
          details: d.details || {},
          detectedAt: new Date(d.detected_at),
          resolvedAt: d.resolved_at ? new Date(d.resolved_at) : undefined
        }));
      }
    } catch (err: any) {
      logger.warn(`[PaymentReconciliationService] DB listFindings error: ${err.message}`);
    }

    return [];
  }
}
