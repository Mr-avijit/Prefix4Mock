// =============================================================================
// PREFIX4MOCK — PHASE 8 TEST SUITE
// File: backend/src/tests/test-phase8-payment-integration-readiness.ts
// Description: Comprehensive test suite for Phase 8 Payment Integration
//              Readiness & Billing Reliability Architecture (30 test cases).
// =============================================================================

import assert from 'assert';
import crypto from 'crypto';
import { MockPaymentProvider } from '../services/mock-payment-provider.service';
import { PaymentLifecycleService } from '../services/payment-lifecycle.service';
import { PaymentIdempotencyService } from '../services/payment-idempotency.service';
import { PaymentReconciliationService } from '../services/payment-reconciliation.service';
import { PaymentState } from '../services/payment-provider.interface';

let passCount = 0;
let failCount = 0;

function runTest(testName: string, testFn: () => void | Promise<void>) {
  return async () => {
    try {
      await testFn();
      console.log(`  ✓ PASS: ${testName}`);
      passCount++;
    } catch (err: any) {
      console.error(`  ✗ FAIL: ${testName}`);
      console.error(`    Error: ${err.message}`);
      failCount++;
    }
  };
}

async function runAllTests() {
  console.log('=============================================================================');
  console.log('PREFIX4MOCK — PHASE 8 TEST SUITE: PAYMENT INTEGRATION READINESS & RELIABILITY');
  console.log('=============================================================================');

  // Reset all state before suite
  MockPaymentProvider.resetStore();
  PaymentLifecycleService.resetStore();
  PaymentIdempotencyService.resetStore();
  PaymentReconciliationService.resetStore();

  const tests = [
    // ── Module 1: Mock Payment Provider & Simulation Capabilities (Cases 01-15) ──
    runTest('Case 01: Mock order creation success (INR, integer paise, mock_ord_ prefix, CREATED status)', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_001',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier Mock',
        durationType: '1m',
        amountPaise: 49900, // ₹499.00
        currency: 'INR'
      });

      assert.ok(order.orderId.startsWith('mock_ord_'), 'Order ID must have mock_ord_ prefix');
      assert.strictEqual(order.provider, 'mock', 'Provider must be mock');
      assert.strictEqual(order.amountPaise, 49900, 'Amount must match integer paise');
      assert.strictEqual(order.currency, 'INR', 'Currency must be INR');
      assert.strictEqual(order.status, 'CREATED', 'Initial status must be CREATED');
    }),

    runTest('Case 02: Mock order creation rejects non-INR currency (e.g. USD)', async () => {
      const provider = new MockPaymentProvider();
      await assert.rejects(
        async () => {
          await provider.createOrder({
            userId: 'usr_mock_002',
            planId: 'pln_mock_pro',
            planName: 'Pro Tier',
            durationType: '1m',
            amountPaise: 49900,
            currency: 'USD'
          });
        },
        /Unsupported currency: USD/,
        'Must reject non-INR currencies'
      );
    }),

    runTest('Case 03: Mock order creation rejects zero or negative amounts', async () => {
      const provider = new MockPaymentProvider();
      await assert.rejects(
        async () => {
          await provider.createOrder({
            userId: 'usr_mock_003',
            planId: 'pln_mock_pro',
            planName: 'Pro Tier',
            durationType: '1m',
            amountPaise: 0,
            currency: 'INR'
          });
        },
        /Invalid payment amount/,
        'Must reject 0 amount paise'
      );

      await assert.rejects(
        async () => {
          await provider.createOrder({
            userId: 'usr_mock_003',
            planId: 'pln_mock_pro',
            planName: 'Pro Tier',
            durationType: '1m',
            amountPaise: -100,
            currency: 'INR'
          });
        },
        /Invalid payment amount/,
        'Must reject negative amount paise'
      );
    }),

    runTest('Case 04: Mock order creation simulation timeout mode (SIMULATION_GATEWAY_TIMEOUT)', async () => {
      const provider = new MockPaymentProvider();
      MockPaymentProvider.setSimulationMode('TIMEOUT');

      await assert.rejects(
        async () => {
          await provider.createOrder({
            userId: 'usr_mock_004',
            planId: 'pln_mock_pro',
            planName: 'Pro Tier',
            durationType: '1m',
            amountPaise: 49900,
            currency: 'INR'
          });
        },
        (err: any) => {
          assert.strictEqual(err.code, 'SIMULATION_GATEWAY_TIMEOUT');
          return true;
        },
        'Must throw SIMULATION_GATEWAY_TIMEOUT in timeout simulation mode'
      );

      MockPaymentProvider.setSimulationMode('SUCCESS');
    }),

    runTest('Case 05: Mock order creation simulation failure mode (SIMULATION_ORDER_CREATION_FAILED)', async () => {
      const provider = new MockPaymentProvider();
      MockPaymentProvider.setSimulationMode('FAILURE');

      await assert.rejects(
        async () => {
          await provider.createOrder({
            userId: 'usr_mock_005',
            planId: 'pln_mock_pro',
            planName: 'Pro Tier',
            durationType: '1m',
            amountPaise: 49900,
            currency: 'INR'
          });
        },
        (err: any) => {
          assert.strictEqual(err.code, 'SIMULATION_ORDER_CREATION_FAILED');
          return true;
        },
        'Must throw SIMULATION_ORDER_CREATION_FAILED in failure simulation mode'
      );

      MockPaymentProvider.setSimulationMode('SUCCESS');
    }),

    runTest('Case 06: Mock payment verification success (valid HMAC signature, status CAPTURED)', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_006',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 99900,
        currency: 'INR'
      });

      const paymentId = 'pay_sim_006';
      const signature = MockPaymentProvider.generateSignature(order.orderId, paymentId);

      const result = await provider.verifyPayment({
        orderId: order.orderId,
        paymentId,
        signature
      });

      assert.strictEqual(result.valid, true, 'Verification must succeed with valid signature');
      assert.strictEqual(result.status, 'CAPTURED', 'Status must be CAPTURED');
      assert.strictEqual(result.amountPaise, 99900, 'Amount must be preserved');
    }),

    runTest('Case 07: Mock payment verification rejects invalid signature', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_007',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 49900,
        currency: 'INR'
      });

      const result = await provider.verifyPayment({
        orderId: order.orderId,
        paymentId: 'pay_sim_007',
        signature: 'invalid_tampered_signature_hex'
      });

      assert.strictEqual(result.valid, false, 'Verification must fail with invalid signature');
      assert.strictEqual(result.status, 'FAILED', 'Status must be FAILED');
      assert.strictEqual(result.error, 'INVALID_SIGNATURE');
    }),

    runTest('Case 08: Mock payment verification simulation signature error mode', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_008',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 49900,
        currency: 'INR'
      });

      MockPaymentProvider.setSimulationMode('SIGNATURE_ERROR');
      const signature = MockPaymentProvider.generateSignature(order.orderId, 'pay_sim_008');

      const result = await provider.verifyPayment({
        orderId: order.orderId,
        paymentId: 'pay_sim_008',
        signature
      });

      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.error, 'INVALID_SIGNATURE');
      MockPaymentProvider.setSimulationMode('SUCCESS');
    }),

    runTest('Case 09: Mock payment verification simulation payment failure mode', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_009',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 49900,
        currency: 'INR'
      });

      MockPaymentProvider.setSimulationMode('FAILURE');
      const signature = MockPaymentProvider.generateSignature(order.orderId, 'pay_sim_009');

      const result = await provider.verifyPayment({
        orderId: order.orderId,
        paymentId: 'pay_sim_009',
        signature
      });

      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.error, 'PAYMENT_FAILED_SIMULATED');
      MockPaymentProvider.setSimulationMode('SUCCESS');
    }),

    runTest('Case 10: Mock payment verification simulation user cancellation mode', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_010',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 49900,
        currency: 'INR'
      });

      MockPaymentProvider.setSimulationMode('CANCELLED');
      const signature = MockPaymentProvider.generateSignature(order.orderId, 'pay_sim_010');

      const result = await provider.verifyPayment({
        orderId: order.orderId,
        paymentId: 'pay_sim_010',
        signature
      });

      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.status, 'CANCELLED');
      assert.strictEqual(result.error, 'PAYMENT_CANCELLED_BY_USER');
      MockPaymentProvider.setSimulationMode('SUCCESS');
    }),

    runTest('Case 11: Mock payment verification rejects expired order', async () => {
      const provider = new MockPaymentProvider();
      MockPaymentProvider.setSimulationMode('EXPIRED');

      const order = await provider.createOrder({
        userId: 'usr_mock_011',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 49900,
        currency: 'INR'
      });

      assert.strictEqual(order.status, 'EXPIRED');

      MockPaymentProvider.setSimulationMode('SUCCESS');
      const signature = MockPaymentProvider.generateSignature(order.orderId, 'pay_sim_011');

      const result = await provider.verifyPayment({
        orderId: order.orderId,
        paymentId: 'pay_sim_011',
        signature
      });

      assert.strictEqual(result.valid, false);
      assert.strictEqual(result.status, 'EXPIRED');
      assert.strictEqual(result.error, 'ORDER_EXPIRED');
    }),

    runTest('Case 12: Mock webhook signature verification with valid secret', async () => {
      const provider = new MockPaymentProvider();
      const secret = MockPaymentProvider.getSimulatedSecret();
      const payload = JSON.stringify({ event: 'payment.captured', id: 'evt_sim_012' });
      const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

      const isValid = provider.verifyWebhookSignature(payload, signature, secret);
      assert.strictEqual(isValid, true, 'Webhook signature must be valid');
    }),

    runTest('Case 13: Mock webhook signature verification rejects tampered payload or bad secret', async () => {
      const provider = new MockPaymentProvider();
      const secret = MockPaymentProvider.getSimulatedSecret();
      const payload = JSON.stringify({ event: 'payment.captured', id: 'evt_sim_013' });
      const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');

      const tamperedPayload = JSON.stringify({ event: 'payment.captured', id: 'evt_sim_013_tampered' });
      const isTamperedValid = provider.verifyWebhookSignature(tamperedPayload, signature, secret);
      assert.strictEqual(isTamperedValid, false, 'Tampered payload must fail verification');

      const isBadSecretValid = provider.verifyWebhookSignature(payload, signature, 'wrong_secret_123');
      assert.strictEqual(isBadSecretValid, false, 'Bad secret must fail verification');
    }),

    runTest('Case 14: Mock webhook parsing into structured WebhookEvent', async () => {
      const provider = new MockPaymentProvider();
      const { rawBody, signature, eventId } = MockPaymentProvider.createSimulatedWebhookPayload(
        'payment.captured',
        'mock_ord_014',
        'mock_pay_014',
        49900,
        'INR'
      );

      const event = provider.parseWebhookEvent(rawBody, { 'x-mock-signature': signature });
      assert.strictEqual(event.eventId, eventId);
      assert.strictEqual(event.eventType, 'payment.captured');
      assert.strictEqual(event.provider, 'mock');
      assert.strictEqual(event.orderId, 'mock_ord_014');
      assert.strictEqual(event.paymentId, 'mock_pay_014');
      assert.strictEqual(event.amountPaise, 49900);
      assert.strictEqual(event.currency, 'INR');
      assert.strictEqual(event.signatureValid, true);
    }),

    runTest('Case 15: Mock payment refund execution', async () => {
      const provider = new MockPaymentProvider();
      const order = await provider.createOrder({
        userId: 'usr_mock_015',
        planId: 'pln_mock_pro',
        planName: 'Pro Tier',
        durationType: '1m',
        amountPaise: 49900,
        currency: 'INR'
      });

      const paymentId = 'pay_sim_015';
      const signature = MockPaymentProvider.generateSignature(order.orderId, paymentId);
      await provider.verifyPayment({ orderId: order.orderId, paymentId, signature });

      const refund = await provider.refundPayment({
        paymentId,
        amountPaise: 49900,
        reason: 'Customer requested simulated cancellation'
      });

      assert.ok(refund.refundId.startsWith('mock_rfnd_'));
      assert.strictEqual(refund.paymentId, paymentId);
      assert.strictEqual(refund.amountPaise, 49900);
      assert.strictEqual(refund.status, 'SUCCESS');
    }),

    // ── Module 2: Idempotency Engine & Deduplication (Cases 16-20) ──
    runTest('Case 16: Idempotency reservation - new key can proceed', async () => {
      const key = 'idemp_key_016';
      const payload = { userId: 'usr_16', planId: 'plan_16', amount: 499 };

      const res = await PaymentIdempotencyService.reserve({
        key,
        resourceType: 'checkout_order',
        payload
      });

      assert.strictEqual(res.canProceed, true);
      assert.strictEqual(res.isDuplicate, false);
      assert.strictEqual(res.status, 'NEW');
    }),

    runTest('Case 17: Idempotency reservation - duplicate key with identical payload returns cached resolution', async () => {
      const key = 'idemp_key_017';
      const payload = { userId: 'usr_17', planId: 'plan_17', amount: 499 };

      await PaymentIdempotencyService.reserve({ key, resourceType: 'checkout_order', payload });
      await PaymentIdempotencyService.resolve(key, { orderId: 'ord_17', success: true }, 'ord_17');

      const secondAttempt = await PaymentIdempotencyService.reserve({
        key,
        resourceType: 'checkout_order',
        payload
      });

      assert.strictEqual(secondAttempt.canProceed, false);
      assert.strictEqual(secondAttempt.isDuplicate, true);
      assert.strictEqual(secondAttempt.status, 'RESOLVED');
      assert.deepStrictEqual(secondAttempt.cachedResponse, { orderId: 'ord_17', success: true });
    }),

    runTest('Case 18: Idempotency reservation - duplicate key with different payload rejects with IDEMPOTENCY_KEY_MISMATCH', async () => {
      const key = 'idemp_key_018';
      const originalPayload = { userId: 'usr_18', amount: 499 };
      const modifiedPayload = { userId: 'usr_18', amount: 999 }; // altered payload

      await PaymentIdempotencyService.reserve({ key, resourceType: 'checkout_order', payload: originalPayload });
      await PaymentIdempotencyService.resolve(key, { orderId: 'ord_18' });

      const mismatchAttempt = await PaymentIdempotencyService.reserve({
        key,
        resourceType: 'checkout_order',
        payload: modifiedPayload
      });

      assert.strictEqual(mismatchAttempt.canProceed, false);
      assert.strictEqual(mismatchAttempt.code, 'IDEMPOTENCY_KEY_MISMATCH');
    }),

    runTest('Case 19: Idempotency reservation - concurrent in-flight request rejects with CONCURRENT_REQUEST_IN_PROGRESS', async () => {
      const key = 'idemp_key_019';
      const payload = { userId: 'usr_19', amount: 499 };

      // First reservation leaves it IN_PROGRESS (not resolved yet)
      const first = await PaymentIdempotencyService.reserve({ key, resourceType: 'checkout_order', payload });
      assert.strictEqual(first.canProceed, true);

      // Concurrent second request before first finishes
      const concurrent = await PaymentIdempotencyService.reserve({ key, resourceType: 'checkout_order', payload });
      assert.strictEqual(concurrent.canProceed, false);
      assert.strictEqual(concurrent.isConcurrent, true);
      assert.strictEqual(concurrent.code, 'CONCURRENT_REQUEST_IN_PROGRESS');
    }),

    runTest('Case 20: Idempotency failure allows retry after failure', async () => {
      const key = 'idemp_key_020';
      const payload = { userId: 'usr_20', amount: 499 };

      await PaymentIdempotencyService.reserve({ key, resourceType: 'checkout_order', payload });
      await PaymentIdempotencyService.fail(key, { error: 'Network timeout' });

      // Retry attempt with same payload should now be allowed
      const retry = await PaymentIdempotencyService.reserve({ key, resourceType: 'checkout_order', payload });
      assert.strictEqual(retry.canProceed, true);
      assert.strictEqual(retry.status, 'NEW');
    }),

    // ── Module 3: Payment Lifecycle State Machine & Invariants (Cases 21-25) ──
    runTest('Case 21: Authoritative state transition matrix: CREATED -> PENDING -> PROCESSING -> AUTHORIZED -> CAPTURED', async () => {
      const paymentId = 'pay_lifecycle_021';
      PaymentLifecycleService.setPaymentState(paymentId, 'CREATED');

      const t1 = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'PENDING',
        actorType: 'SYSTEM',
        reason: 'Order created'
      });
      assert.strictEqual(t1.success, true);
      assert.strictEqual(t1.currentStatus, 'PENDING');

      const t2 = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'PROCESSING',
        actorType: 'SYSTEM',
        reason: 'Payment gateway processing'
      });
      assert.strictEqual(t2.success, true);
      assert.strictEqual(t2.currentStatus, 'PROCESSING');

      const t3 = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'AUTHORIZED',
        actorType: 'SYSTEM',
        reason: 'Gateway authorization acquired'
      });
      assert.strictEqual(t3.success, true);
      assert.strictEqual(t3.currentStatus, 'AUTHORIZED');

      const t4 = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'CAPTURED',
        actorType: 'PROVIDER_WEBHOOK',
        reason: 'Payment captured event'
      });
      assert.strictEqual(t4.success, true);
      assert.strictEqual(t4.currentStatus, 'CAPTURED');
    }),

    runTest('Case 22: Out-of-order webhook protection: CAPTURED payment rejects transition to FAILED or PENDING', async () => {
      const paymentId = 'pay_lifecycle_022';
      PaymentLifecycleService.setPaymentState(paymentId, 'CAPTURED');

      // Attempt out-of-order FAILED event on already CAPTURED payment
      const failedTransition = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'FAILED',
        actorType: 'PROVIDER_WEBHOOK',
        reason: 'Late out-of-order failure webhook'
      });

      assert.strictEqual(failedTransition.success, false);
      assert.strictEqual(failedTransition.currentStatus, 'CAPTURED', 'Status must stay CAPTURED');
      assert.strictEqual(failedTransition.code, 'OUT_OF_ORDER_EVENT_IGNORED');

      // Attempt out-of-order PENDING event
      const pendingTransition = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'PENDING',
        actorType: 'PROVIDER_WEBHOOK',
        reason: 'Late pending event'
      });

      assert.strictEqual(pendingTransition.success, false);
      assert.strictEqual(pendingTransition.currentStatus, 'CAPTURED');
      assert.strictEqual(pendingTransition.code, 'OUT_OF_ORDER_EVENT_IGNORED');
    }),

    runTest('Case 23: Terminal state invariant: Terminal states (FAILED, CANCELLED, EXPIRED, REFUNDED) cannot transition to CAPTURED', async () => {
      const terminalStates: PaymentState[] = ['FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'];

      for (const term of terminalStates) {
        const paymentId = `pay_term_${term.toLowerCase()}`;
        PaymentLifecycleService.setPaymentState(paymentId, term);

        const attempt = await PaymentLifecycleService.transition({
          paymentId,
          toStatus: 'CAPTURED',
          actorType: 'SYSTEM',
          reason: 'Illegal activation attempt on terminal state'
        });

        assert.strictEqual(attempt.success, false, `Terminal state ${term} must not transition to CAPTURED`);
        assert.strictEqual(attempt.code, 'TERMINAL_STATE_CANNOT_CAPTURE');
        assert.strictEqual(attempt.currentStatus, term);
      }
    }),

    runTest('Case 24: Payment lifecycle append-only audit trail logging with actor, reason, and sanitized metadata', async () => {
      const paymentId = 'pay_audit_024';
      PaymentLifecycleService.setPaymentState(paymentId, 'CREATED');

      await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'PENDING',
        actorType: 'USER',
        actorId: 'usr_audit_24',
        reason: 'Initiated checkout',
        metadata: { client: 'web', plan: 'pro' }
      });

      await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'CAPTURED',
        actorType: 'PROVIDER_WEBHOOK',
        actorId: 'mock_webhook',
        reason: 'Webhook confirmation',
        metadata: { gateway: 'mock', amount: 499 }
      });

      const history = await PaymentLifecycleService.getTransitions(paymentId);
      assert.strictEqual(history.length, 2);
      assert.strictEqual(history[0].fromStatus, 'CREATED');
      assert.strictEqual(history[0].toStatus, 'PENDING');
      assert.strictEqual(history[0].actorId, 'usr_audit_24');
      assert.strictEqual(history[1].fromStatus, 'PENDING');
      assert.strictEqual(history[1].toStatus, 'CAPTURED');
      assert.strictEqual(history[1].actorType, 'PROVIDER_WEBHOOK');
    }),

    runTest('Case 25: Sensitive data redaction in transition metadata (signatures, secrets, tokens redacted)', async () => {
      const paymentId = 'pay_redact_025';
      PaymentLifecycleService.setPaymentState(paymentId, 'PENDING');

      const res = await PaymentLifecycleService.transition({
        paymentId,
        toStatus: 'CAPTURED',
        actorType: 'PROVIDER_WEBHOOK',
        metadata: {
          signature: 'secret_hmac_hex_should_not_leak',
          secret: 'private_key_material',
          token: 'sensitive_jwt_token',
          safeField: 'standard_payload_info'
        }
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.transitionRecord?.metadata?.signature, '[REDACTED]');
      assert.strictEqual(res.transitionRecord?.metadata?.secret, '[REDACTED]');
      assert.strictEqual(res.transitionRecord?.metadata?.token, '[REDACTED]');
      assert.strictEqual(res.transitionRecord?.metadata?.safeField, 'standard_payload_info');
    }),

    // ── Module 4: Payment Reconciliation Engine (Cases 26-30) ──
    runTest('Case 26: Reconciliation engine detects AMOUNT_MISMATCH between expected and gateway order', async () => {
      const reconciliation = await PaymentReconciliationService.reconcilePayment({
        orderId: 'ord_rec_026',
        expectedAmountPaise: 49900, // expected ₹499
        gatewayOrder: {
          id: 'ord_rec_026',
          amount: 39900, // mismatch: ₹399
          currency: 'INR',
          status: 'created'
        }
      });

      assert.strictEqual(reconciliation.isConsistent, false);
      const mismatch = reconciliation.findings.find(f => f.discrepancyType === 'AMOUNT_MISMATCH');
      assert.ok(mismatch, 'Must record AMOUNT_MISMATCH finding');
      assert.strictEqual(mismatch?.expectedState, '49900 paise');
      assert.strictEqual(mismatch?.actualState, '39900 paise');
    }),

    runTest('Case 27: Reconciliation engine detects CURRENCY_MISMATCH when non-INR is present', async () => {
      const reconciliation = await PaymentReconciliationService.reconcilePayment({
        orderId: 'ord_rec_027',
        expectedCurrency: 'USD', // non-INR expectation
        gatewayOrder: {
          id: 'ord_rec_027',
          amount: 49900,
          currency: 'USD',
          status: 'created'
        }
      });

      assert.strictEqual(reconciliation.isConsistent, false);
      const currFindings = reconciliation.findings.filter(f => f.discrepancyType === 'CURRENCY_MISMATCH');
      assert.ok(currFindings.length > 0, 'Must record CURRENCY_MISMATCH finding');
    }),

    runTest('Case 28: Reconciliation engine detects ORPHAN_PAYMENT (gateway payment exists without DB record)', async () => {
      const reconciliation = await PaymentReconciliationService.reconcilePayment({
        gatewayPayment: {
          id: 'pay_orphan_028',
          order_id: 'ord_orphan_028',
          amount: 49900,
          currency: 'INR',
          status: 'captured'
        },
        dbPayment: undefined // DB record missing
      });

      assert.strictEqual(reconciliation.isConsistent, false);
      const orphan = reconciliation.findings.find(f => f.discrepancyType === 'ORPHAN_PAYMENT');
      assert.ok(orphan, 'Must record ORPHAN_PAYMENT');
      assert.strictEqual(orphan?.paymentId, 'pay_orphan_028');
    }),

    runTest('Case 29: Reconciliation engine detects ORPHAN_ORDER (gateway order exists without subscription or payment record)', async () => {
      const reconciliation = await PaymentReconciliationService.reconcilePayment({
        gatewayOrder: {
          id: 'ord_orphan_029',
          amount: 49900,
          currency: 'INR',
          status: 'created'
        },
        dbPayment: undefined,
        dbSubscription: undefined
      });

      assert.strictEqual(reconciliation.isConsistent, false);
      const orphanOrder = reconciliation.findings.find(f => f.discrepancyType === 'ORPHAN_ORDER');
      assert.ok(orphanOrder, 'Must record ORPHAN_ORDER');
      assert.strictEqual(orphanOrder?.orderId, 'ord_orphan_029');
    }),

    runTest('Case 30: Reconciliation engine detects STATUS_INCONSISTENCY (gateway paid but DB pending)', async () => {
      const reconciliation = await PaymentReconciliationService.reconcilePayment({
        gatewayPayment: {
          id: 'pay_inconsistent_030',
          order_id: 'ord_inconsistent_030',
          amount: 49900,
          currency: 'INR',
          status: 'captured' // Gateway says paid/captured
        },
        dbPayment: {
          id: 'db_pay_030',
          gateway_order_id: 'ord_inconsistent_030',
          amount: 499.00,
          currency: 'INR',
          status: 'pending' // DB says pending
        }
      });

      assert.strictEqual(reconciliation.isConsistent, false);
      const inconsistency = reconciliation.findings.find(f => f.discrepancyType === 'STATUS_INCONSISTENCY');
      assert.ok(inconsistency, 'Must record STATUS_INCONSISTENCY');
      assert.strictEqual(inconsistency?.expectedState, 'captured');
      assert.strictEqual(inconsistency?.actualState, 'pending');
    })
  ];

  for (const test of tests) {
    await test();
  }

  console.log('=============================================================================');
  console.log(`PHASE 8 TEST RESULTS: TOTAL: ${tests.length} | PASS: ${passCount} | FAIL: ${failCount}`);
  console.log('=============================================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal Phase 8 test harness error:', err);
  process.exit(1);
});
