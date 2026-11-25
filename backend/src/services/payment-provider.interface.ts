// =============================================================================
// PREFIX4MOCK — PHASE 8: PAYMENT INTEGRATION READINESS ARCHITECTURE
// File: backend/src/services/payment-provider.interface.ts
// =============================================================================

export type PaymentState =
  | 'CREATED'
  | 'PENDING'
  | 'PROCESSING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'DISPUTED';

export type PaymentSimulationMode =
  | 'SUCCESS'
  | 'FAILURE'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'SIGNATURE_ERROR'
  | 'EXPIRED';

export interface CreateOrderParams {
  userId: string;
  planId: string;
  planName: string;
  durationType: string;
  amountPaise: number; // Server-authoritative integer paise (e.g. ₹499.00 = 49900)
  currency: string;   // Must be 'INR'
  receipt?: string;
  metadata?: Record<string, any>;
  idempotencyKey?: string;
}

export interface PaymentOrderResult {
  orderId: string;
  provider: string;
  amountPaise: number;
  currency: string;
  receipt: string;
  status: PaymentState;
  createdAt: Date;
  metadata?: Record<string, any>;
}

export interface VerifyPaymentParams {
  orderId: string;
  paymentId: string;
  signature: string;
  rawBody?: string;
  secret?: string;
}

export interface VerifyPaymentResult {
  valid: boolean;
  orderId: string;
  paymentId: string;
  status: PaymentState;
  amountPaise?: number;
  currency?: string;
  error?: string;
}

export interface WebhookEvent {
  eventId: string;
  eventType: string; // e.g. 'payment.captured', 'payment.failed', 'order.paid', 'payment.refunded'
  provider: string;
  orderId?: string;
  paymentId?: string;
  amountPaise?: number;
  currency?: string;
  payload: any;
  signatureValid: boolean;
  timestamp: Date;
}

export interface RefundParams {
  paymentId: string;
  amountPaise?: number; // Partial or full refund in paise
  reason?: string;
  idempotencyKey?: string;
}

export interface RefundResult {
  refundId: string;
  paymentId: string;
  amountPaise: number;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  createdAt: Date;
  error?: string;
}

/**
 * Universal interface for all payment providers (Gateway agnostic: Mock, Razorpay, Stripe, etc.)
 */
export interface IPaymentProvider {
  readonly providerName: string;

  /**
   * Creates a payment order with the gateway or simulator.
   */
  createOrder(params: CreateOrderParams): Promise<PaymentOrderResult>;

  /**
   * Verifies client-side or gateway payment signature.
   */
  verifyPayment(params: VerifyPaymentParams): Promise<VerifyPaymentResult>;

  /**
   * Cryptographically verifies webhook HMAC signature.
   */
  verifyWebhookSignature(
    payload: string | Buffer,
    signature: string,
    secret?: string
  ): boolean;

  /**
   * Parses raw webhook body and headers into a standardized WebhookEvent.
   */
  parseWebhookEvent(
    payload: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookEvent;

  /**
   * Initiates a refund for a previously captured payment.
   */
  refundPayment(params: RefundParams): Promise<RefundResult>;
}
