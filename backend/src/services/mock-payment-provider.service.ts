// =============================================================================
// PREFIX4MOCK — PHASE 8: PAYMENT INTEGRATION READINESS ARCHITECTURE
// File: backend/src/services/mock-payment-provider.service.ts
// =============================================================================

import crypto from 'crypto';
import {
  IPaymentProvider,
  PaymentState,
  PaymentSimulationMode,
  CreateOrderParams,
  PaymentOrderResult,
  VerifyPaymentParams,
  VerifyPaymentResult,
  WebhookEvent,
  RefundParams,
  RefundResult
} from './payment-provider.interface';

export class MockPaymentProvider implements IPaymentProvider {
  public readonly providerName = 'mock';
  private static simulationMode: PaymentSimulationMode = 'SUCCESS';
  private static defaultSecret = 'mock_secret_sim_prefix4mock_2026';

  // In-memory simulation stores for testing without network/external gateway
  private static orders = new Map<string, PaymentOrderResult>();
  private static payments = new Map<string, {
    paymentId: string;
    orderId: string;
    amountPaise: number;
    currency: string;
    status: PaymentState;
    createdAt: Date;
  }>();
  private static refunds = new Map<string, RefundResult>();

  // ── Simulator Control Methods ──

  public static setSimulationMode(mode: PaymentSimulationMode): void {
    MockPaymentProvider.simulationMode = mode;
  }

  public static getSimulationMode(): PaymentSimulationMode {
    return MockPaymentProvider.simulationMode;
  }

  public static resetStore(): void {
    MockPaymentProvider.simulationMode = 'SUCCESS';
    MockPaymentProvider.orders.clear();
    MockPaymentProvider.payments.clear();
    MockPaymentProvider.refunds.clear();
  }

  public static getSimulatedSecret(): string {
    return MockPaymentProvider.defaultSecret;
  }

  /**
   * Helper to generate a valid HMAC signature for mock payments.
   */
  public static generateSignature(
    orderId: string,
    paymentId: string,
    secret: string = MockPaymentProvider.defaultSecret
  ): string {
    const payload = `${orderId}|${paymentId}`;
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  /**
   * Helper to create a simulated webhook payload with valid signature.
   */
  public static createSimulatedWebhookPayload(
    eventType: string,
    orderId: string,
    paymentId: string,
    amountPaise: number,
    currency: string = 'INR',
    secret: string = MockPaymentProvider.defaultSecret
  ): { rawBody: string; signature: string; eventId: string } {
    const eventId = `evt_mock_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const payloadObj = {
      id: eventId,
      entity: 'event',
      event: eventType,
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: orderId,
            amount: amountPaise,
            currency,
            status: eventType === 'payment.captured' ? 'captured' : 'failed'
          }
        },
        order: {
          entity: {
            id: orderId,
            amount: amountPaise,
            currency,
            status: eventType === 'payment.captured' ? 'paid' : 'attempted'
          }
        }
      }
    };

    const rawBody = JSON.stringify(payloadObj);
    const signature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    return { rawBody, signature, eventId };
  }

  // ── IPaymentProvider Implementation ──

  public async createOrder(params: CreateOrderParams): Promise<PaymentOrderResult> {
    // 1. Currency enforcement: Must be INR
    if (params.currency !== 'INR') {
      throw new Error(`Unsupported currency: ${params.currency}. Mock gateway only supports INR.`);
    }

    // 2. Amount validation: Server-authoritative integer paise > 0
    if (!params.amountPaise || params.amountPaise <= 0 || !Number.isInteger(params.amountPaise)) {
      throw new Error(`Invalid payment amount: ${params.amountPaise}. Amount must be positive integer paise.`);
    }

    // 3. Evaluate simulation mode
    if (MockPaymentProvider.simulationMode === 'TIMEOUT') {
      const err: any = new Error('Gateway timed out during order creation (Simulated).');
      err.code = 'SIMULATION_GATEWAY_TIMEOUT';
      throw err;
    }

    if (MockPaymentProvider.simulationMode === 'FAILURE') {
      const err: any = new Error('Gateway rejected order creation (Simulated).');
      err.code = 'SIMULATION_ORDER_CREATION_FAILED';
      throw err;
    }

    const orderId = `mock_ord_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const initialStatus: PaymentState = MockPaymentProvider.simulationMode === 'EXPIRED' ? 'EXPIRED' : 'CREATED';

    const orderResult: PaymentOrderResult = {
      orderId,
      provider: this.providerName,
      amountPaise: params.amountPaise,
      currency: params.currency,
      receipt: params.receipt || `rcpt_${Date.now()}`,
      status: initialStatus,
      createdAt: new Date(),
      metadata: {
        ...params.metadata,
        userId: params.userId,
        planId: params.planId,
        durationType: params.durationType,
        simulationMode: MockPaymentProvider.simulationMode
      }
    };

    MockPaymentProvider.orders.set(orderId, orderResult);
    return orderResult;
  }

  public async verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    const { orderId, paymentId, signature, secret = MockPaymentProvider.defaultSecret } = params;

    // 1. Enforce simulation mode overrides
    if (MockPaymentProvider.simulationMode === 'SIGNATURE_ERROR') {
      return {
        valid: false,
        orderId,
        paymentId,
        status: 'FAILED',
        error: 'INVALID_SIGNATURE'
      };
    }

    if (MockPaymentProvider.simulationMode === 'FAILURE') {
      return {
        valid: false,
        orderId,
        paymentId,
        status: 'FAILED',
        error: 'PAYMENT_FAILED_SIMULATED'
      };
    }

    if (MockPaymentProvider.simulationMode === 'CANCELLED') {
      return {
        valid: false,
        orderId,
        paymentId,
        status: 'CANCELLED',
        error: 'PAYMENT_CANCELLED_BY_USER'
      };
    }

    // 2. Cryptographic signature check
    const expectedSignature = MockPaymentProvider.generateSignature(orderId, paymentId, secret);
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(signature || '', 'utf8');
    const valid = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!valid) {
      return {
        valid: false,
        orderId,
        paymentId,
        status: 'FAILED',
        error: 'INVALID_SIGNATURE'
      };
    }

    // 3. Check order existence and status
    const existingOrder = MockPaymentProvider.orders.get(orderId);
    if (existingOrder && existingOrder.status === 'EXPIRED') {
      return {
        valid: false,
        orderId,
        paymentId,
        status: 'EXPIRED',
        error: 'ORDER_EXPIRED'
      };
    }

    const amountPaise = existingOrder ? existingOrder.amountPaise : 0;
    const currency = existingOrder ? existingOrder.currency : 'INR';

    // Store successful payment
    MockPaymentProvider.payments.set(paymentId, {
      paymentId,
      orderId,
      amountPaise,
      currency,
      status: 'CAPTURED',
      createdAt: new Date()
    });

    if (existingOrder) {
      existingOrder.status = 'CAPTURED';
    }

    return {
      valid: true,
      orderId,
      paymentId,
      status: 'CAPTURED',
      amountPaise,
      currency
    };
  }

  public verifyWebhookSignature(
    payload: string | Buffer,
    signature: string,
    secret: string = MockPaymentProvider.defaultSecret
  ): boolean {
    if (!signature) return false;
    try {
      const rawBody = typeof payload === 'string' ? payload : payload.toString('utf8');
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      const expectedBuf = Buffer.from(expected, 'utf8');
      const actualBuf = Buffer.from(signature, 'utf8');
      return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    } catch {
      return false;
    }
  }

  public parseWebhookEvent(
    payload: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookEvent {
    const rawBody = typeof payload === 'string' ? payload : payload.toString('utf8');
    const signature = (
      headers['x-mock-signature'] ||
      headers['x-provider-signature'] ||
      headers['x-razorpay-signature'] ||
      ''
    ) as string;

    const signatureValid = this.verifyWebhookSignature(rawBody, signature);

    let parsed: any = {};
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = {};
    }

    const eventId = parsed.id || `evt_${Date.now()}`;
    const eventType = parsed.event || 'unknown';
    const paymentEntity = parsed.payload?.payment?.entity;
    const orderEntity = parsed.payload?.order?.entity;

    return {
      eventId,
      eventType,
      provider: this.providerName,
      orderId: orderEntity?.id || paymentEntity?.order_id,
      paymentId: paymentEntity?.id,
      amountPaise: paymentEntity?.amount || orderEntity?.amount,
      currency: paymentEntity?.currency || orderEntity?.currency || 'INR',
      payload: parsed,
      signatureValid,
      timestamp: parsed.created_at ? new Date(parsed.created_at * 1000) : new Date()
    };
  }

  public async refundPayment(params: RefundParams): Promise<RefundResult> {
    const { paymentId, amountPaise, reason } = params;

    const refundId = `mock_rfnd_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const existingPayment = MockPaymentProvider.payments.get(paymentId);

    const refundAmount = amountPaise !== undefined ? amountPaise : (existingPayment ? existingPayment.amountPaise : 0);

    const result: RefundResult = {
      refundId,
      paymentId,
      amountPaise: refundAmount,
      status: 'SUCCESS',
      createdAt: new Date()
    };

    if (existingPayment) {
      existingPayment.status = 'REFUNDED';
    }

    MockPaymentProvider.refunds.set(refundId, result);
    return result;
  }
}
