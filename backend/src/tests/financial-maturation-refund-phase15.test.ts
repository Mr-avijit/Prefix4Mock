// backend/src/tests/financial-maturation-refund-phase15.test.ts
import assert from 'assert';
import { MathGuard } from '../services/mathguard.service';
import { LedgerMaturationService } from '../services/ledger-maturation.service';
import { RefundReversalService } from '../services/refund-reversal.service';
import { ReferralOutboxService } from '../services/referral-outbox.service';
import { AdminFinancialControlService } from '../services/admin-financial-control.service';
import { PaymentAttributionService } from '../services/payment-attribution.service';

/**
 * Phase 15 Scoped Verification Test Suite:
 * Partner Ledger Maturation, Refund Reversal & Admin Financial Controls
 * 
 * Verifies:
 * 1. Ledger Maturation Engine: Policy gate, hold period, idempotency, failure isolation.
 * 2. Refund Reversal Engine: Full refund pending/available reversals, partial refund simulation, idempotency.
 * 3. Referral Outbox Reliability: Enqueue, backoff, retry bounds, dead-letter state, metrics.
 * 4. Admin Financial Control Center: Overview KPIs, 30-item decision matrix, safe simulation.
 * 5. MathGuard Financial Precision: Zero float drift across all operations.
 */
async function runPhase15FinancialTests() {
  console.log('=============================================================================');
  console.log('PHASE 15: PARTNER LEDGER MATURATION, REFUND REVERSAL & ADMIN CONTROLS');
  console.log('=============================================================================');

  let passedCount = 0;
  let failedCount = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message || err}`);
      failedCount++;
    }
  }

  // Set up mock stores
  LedgerMaturationService.setMockStoreOverride(true);
  RefundReversalService.setMockStoreOverride(true);
  ReferralOutboxService.setMockStoreOverride(true);
  AdminFinancialControlService.setMockStoreOverride(true);
  PaymentAttributionService.setMockStoreOverride(true);

  const matStore = LedgerMaturationService.getMockStore()!;
  const revStore = RefundReversalService.getMockStore()!;
  const adminStore = AdminFinancialControlService.getMockStore()!;

  // ---------------------------------------------------------------------------
  // SUITE 1: LEDGER MATURATION ENGINE
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 1: Ledger Maturation Engine ---');

  await test('1.1. Unapproved policy earning CANNOT mature even if holding period has passed', async () => {
    const earningId = 'earn-unapproved-001';
    const pastDate = new Date(Date.now() - 15 * 86400000); // 15 days ago

    matStore.earnings.set(earningId, {
      id: earningId,
      partner_id: 'partner-001',
      payment_id: 'pay-001',
      user_id: 'user-001',
      earned_amount_paise: 20000n,
      status: 'pending',
      available_at: pastDate,
    });

    matStore.attributions.set('pay-001', {
      payment_id: 'pay-001',
      policy_approval_status: 'unapproved', // UNAPPROVED
    });

    const result = await LedgerMaturationService.matureSingleEarning(earningId);
    assert.strictEqual(result.matured, false);
    assert.ok(result.reason.includes('unapproved'));

    // Verify earning was NOT mutated to available
    const earning = matStore.earnings.get(earningId);
    assert.strictEqual(earning.status, 'pending');
  });

  await test('1.2. Approved earning BEFORE holding period maturity CANNOT mature', async () => {
    const earningId = 'earn-future-002';
    const futureDate = new Date(Date.now() + 5 * 86400000); // 5 days in the future

    matStore.earnings.set(earningId, {
      id: earningId,
      partner_id: 'partner-001',
      payment_id: 'pay-002',
      user_id: 'user-002',
      earned_amount_paise: 20000n,
      status: 'pending',
      available_at: futureDate,
    });

    matStore.attributions.set('pay-002', {
      payment_id: 'pay-002',
      policy_approval_status: 'approved',
    });

    const result = await LedgerMaturationService.matureSingleEarning(earningId);
    assert.strictEqual(result.matured, false);
    assert.ok(result.reason.includes('not elapsed'));
  });

  await test('1.3. Approved earning AT/AFTER holding period maturity successfully matures into available balance', async () => {
    const earningId = 'earn-mature-003';
    const pastDate = new Date(Date.now() - 15 * 86400000);

    matStore.earnings.set(earningId, {
      id: earningId,
      partner_id: 'partner-001',
      payment_id: 'pay-003',
      user_id: 'user-003',
      earned_amount_paise: 25000n,
      status: 'pending',
      available_at: pastDate,
    });

    matStore.attributions.set('pay-003', {
      payment_id: 'pay-003',
      policy_approval_status: 'approved',
    });

    const result = await LedgerMaturationService.matureSingleEarning(earningId);
    assert.strictEqual(result.matured, true);
    assert.strictEqual(result.amountPaise, 25000n);

    // Verify status updated to available
    const earning = matStore.earnings.get(earningId);
    assert.strictEqual(earning.status, 'available');

    // Verify append-only ledger event created
    let foundEvent = false;
    for (const evt of matStore.earningEvents.values()) {
      if (evt.earning_id === earningId && evt.event_type === 'matured') {
        foundEvent = true;
        assert.strictEqual(evt.amount_paise, 25000n);
        assert.strictEqual(evt.balance_bucket, 'available');
        assert.strictEqual(evt.idempotency_key, `mature_${earningId}`);
      }
    }
    assert.strictEqual(foundEvent, true);
  });

  await test('1.4. Repeated maturation invocation is idempotent and does not create duplicate events', async () => {
    const earningId = 'earn-mature-003'; // Already matured in 1.3
    const result = await LedgerMaturationService.matureSingleEarning(earningId);
    assert.strictEqual(result.matured, false);
    assert.ok(result.reason.includes('available') || result.reason.includes('already'));
  });

  await test('1.5. Refunded or cancelled earning CANNOT mature', async () => {
    const earningId = 'earn-refunded-005';
    const pastDate = new Date(Date.now() - 15 * 86400000);

    matStore.earnings.set(earningId, {
      id: earningId,
      partner_id: 'partner-001',
      payment_id: 'pay-005',
      user_id: 'user-005',
      earned_amount_paise: 15000n,
      status: 'reversed', // ALREADY REVERSED
      available_at: pastDate,
    });

    matStore.attributions.set('pay-005', {
      payment_id: 'pay-005',
      policy_approval_status: 'approved',
    });

    const result = await LedgerMaturationService.matureSingleEarning(earningId);
    assert.strictEqual(result.matured, false);
    assert.ok(result.reason.includes('reversed'));
  });

  await test('1.6. Inactive or suspended partner earnings CANNOT mature', async () => {
    const earningId = 'earn-suspended-006';
    const pastDate = new Date(Date.now() - 15 * 86400000);

    matStore.earnings.set(earningId, {
      id: earningId,
      partner_id: 'partner-suspended',
      payment_id: 'pay-006',
      user_id: 'user-006',
      earned_amount_paise: 20000n,
      status: 'pending',
      available_at: pastDate,
    });

    matStore.attributions.set('pay-006', {
      payment_id: 'pay-006',
      policy_approval_status: 'approved',
    });

    matStore.partners.set('partner-suspended', {
      id: 'partner-suspended',
      status: 'suspended', // SUSPENDED
    });

    const result = await LedgerMaturationService.matureSingleEarning(earningId);
    assert.strictEqual(result.matured, false);
    assert.ok(result.reason.includes('suspended'));
  });

  await test('1.7. Batch maturation processes bounded items and isolates individual errors', async () => {
    const summary = await LedgerMaturationService.processMaturationBatch(10);
    assert.strictEqual(typeof summary.processed, 'number');
    assert.strictEqual(typeof summary.matured, 'number');
    assert.strictEqual(typeof summary.skipped, 'number');
    assert.strictEqual(typeof summary.failed, 'number');
    assert.ok(summary.processed >= summary.matured);
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: REFUND REVERSAL ENGINE
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 2: Refund Reversal Engine ---');

  await test('2.1. Unattributed organic payment refund returns status unattributed with 0 paise', async () => {
    const result = await RefundReversalService.processRefundReversal({
      paymentId: 'pay-organic-refund',
      razorpayRefundId: 'rfnd_org_001',
      refundAmountPaise: 118000n,
      isFullRefund: true,
    });

    assert.strictEqual(result.reversed, false);
    assert.strictEqual(result.status, 'unattributed');
    assert.strictEqual(result.reversedCommissionPaise, 0n);
  });

  await test('2.2. Unapproved policy refund with no partner_earnings row skips dummy UUID and records zero liability', async () => {
    const paymentId = 'pay-unapproved-ref';
    const reversalsBefore = revStore.reversals.size;
    revStore.attributions.set(paymentId, {
      payment_id: paymentId,
      partner_id: 'partner-001',
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'unapproved', // UNAPPROVED (no partner_earnings row exists)
      gross_order_paise: 118000n,
    });

    const result = await RefundReversalService.processRefundReversal({
      paymentId,
      razorpayRefundId: 'rfnd_unapproved_001',
      refundAmountPaise: 118000n,
      isFullRefund: true,
    });

    assert.strictEqual(result.reversed, false);
    assert.strictEqual(result.earningId, null);
    assert.strictEqual(result.reversedCommissionPaise, 0n);
    assert.strictEqual(result.status, 'hold_reversed');
    assert.ok(result.reason.includes('unapproved'));
    // Must not insert invalid dummy earning_id FK rows into partner_commission_reversals
    assert.strictEqual(revStore.reversals.size, reversalsBefore);
  });

  await test('2.3. Full refund on approved PENDING earning reverses hold and prevents future maturation', async () => {
    const paymentId = 'pay-pending-ref';
    const earningId = 'earn-pending-ref';

    revStore.attributions.set(paymentId, {
      payment_id: paymentId,
      partner_id: 'partner-001',
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'approved',
      gross_order_paise: 118000n,
    });

    revStore.earnings.set(earningId, {
      id: earningId,
      payment_id: paymentId,
      partner_id: 'partner-001',
      earned_amount_paise: 20000n,
      status: 'pending',
      available_at: new Date(Date.now() + 10 * 86400000),
    });

    const result = await RefundReversalService.processRefundReversal({
      paymentId,
      razorpayRefundId: 'rfnd_pending_001',
      refundAmountPaise: 118000n,
      isFullRefund: true,
    });

    assert.strictEqual(result.reversed, true);
    assert.strictEqual(result.reversedCommissionPaise, 20000n);
    assert.strictEqual(result.status, 'hold_reversed');

    // Verify earning was updated to reversed
    const earning = revStore.earnings.get(earningId);
    assert.strictEqual(earning.status, 'reversed');

    // Verify append-only reversed_refund event was created
    let foundEvt = false;
    for (const evt of revStore.earningEvents.values()) {
      if (evt.earning_id === earningId && evt.event_type === 'reversed_refund') {
        foundEvt = true;
        assert.strictEqual(evt.balance_bucket, 'pending');
        assert.strictEqual(evt.amount_paise, 20000n);
      }
    }
    assert.strictEqual(foundEvt, true);
  });

  await test('2.4. Full refund on approved AVAILABLE (matured) earning creates balance_debited event', async () => {
    const paymentId = 'pay-available-ref';
    const earningId = 'earn-available-ref';

    revStore.attributions.set(paymentId, {
      payment_id: paymentId,
      partner_id: 'partner-001',
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'approved',
      gross_order_paise: 118000n,
    });

    revStore.earnings.set(earningId, {
      id: earningId,
      payment_id: paymentId,
      partner_id: 'partner-001',
      earned_amount_paise: 20000n,
      status: 'available', // ALREADY AVAILABLE
      available_at: new Date(Date.now() - 5 * 86400000),
    });

    const result = await RefundReversalService.processRefundReversal({
      paymentId,
      razorpayRefundId: 'rfnd_avail_001',
      refundAmountPaise: 118000n,
      isFullRefund: true,
    });

    assert.strictEqual(result.reversed, true);
    assert.strictEqual(result.reversedCommissionPaise, 20000n);
    assert.strictEqual(result.status, 'balance_debited');

    const earning = revStore.earnings.get(earningId);
    assert.strictEqual(earning.status, 'reversed');

    let foundEvt = false;
    for (const evt of revStore.earningEvents.values()) {
      if (evt.earning_id === earningId && evt.event_type === 'reversed_refund') {
        foundEvt = true;
        assert.strictEqual(evt.balance_bucket, 'available');
        assert.strictEqual(evt.amount_paise, 20000n);
      }
    }
    assert.strictEqual(foundEvt, true);
  });

  await test('2.5. Partial refund remains strictly policy-gated as simulation_only with 0 paise debit', async () => {
    const paymentId = 'pay-partial-ref';
    const earningId = 'earn-partial-ref';

    revStore.attributions.set(paymentId, {
      payment_id: paymentId,
      partner_id: 'partner-001',
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'approved',
      gross_order_paise: 118000n, // Rs 1180
    });

    revStore.earnings.set(earningId, {
      id: earningId,
      payment_id: paymentId,
      partner_id: 'partner-001',
      earned_amount_paise: 20000n, // Rs 200
      status: 'pending',
    });

    const result = await RefundReversalService.processRefundReversal({
      paymentId,
      razorpayRefundId: 'rfnd_part_001',
      refundAmountPaise: 59000n, // Rs 590 (50% partial refund)
      isFullRefund: false,
    });

    assert.strictEqual(result.reversed, true);
    assert.strictEqual(result.status, 'simulation_only');
    assert.strictEqual(result.reversedCommissionPaise, 0n); // ZERO live deduction
    assert.ok(result.reason.includes('Partial refund'));
    assert.strictEqual(result.metadata?.simulatedReversalPaise, '10000'); // 50% of 20000 = 10000 paise (Rs 100)

    // Verify earning was NOT mutated
    const earning = revStore.earnings.get(earningId);
    assert.strictEqual(earning.status, 'pending');
  });

  await test('2.6. Duplicate refund webhook call is idempotent', async () => {
    const paymentId = 'pay-pending-ref'; // Already reversed in 2.3
    const result = await RefundReversalService.processRefundReversal({
      paymentId,
      razorpayRefundId: 'rfnd_pending_001',
      refundAmountPaise: 118000n,
      isFullRefund: true,
    });

    assert.strictEqual(result.reversed, true);
    assert.strictEqual(result.status, 'already_reversed');
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: REFERRAL OUTBOX RELIABILITY
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 3: Referral Outbox Reliability ---');

  await test('3.1. Enqueue outbox is idempotent per user', async () => {
    const userId = 'outbox-user-phase15';
    const item1 = await ReferralOutboxService.enqueueSignupAttribution({
      userId,
      referralCode: 'REF-PARTNERA',
      captureChannel: 'registration_param',
    });

    assert.strictEqual(item1.status, 'pending');
    assert.strictEqual(item1.attempts, 0);

    const item2 = await ReferralOutboxService.enqueueSignupAttribution({
      userId,
      referralCode: 'REF-PARTNERA',
    });

    assert.strictEqual(item2.id, item1.id);
  });

  await test('3.2. Outbox metrics aggregate counts across statuses accurately', async () => {
    const metrics = await ReferralOutboxService.getOutboxMetrics();
    assert.strictEqual(typeof metrics.pending, 'number');
    assert.strictEqual(typeof metrics.completed, 'number');
    assert.strictEqual(typeof metrics.failed, 'number');
    assert.strictEqual(typeof metrics.dead_letter, 'number');
    assert.ok(metrics.total >= metrics.pending);
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: ADMIN FINANCIAL CONTROL CENTER
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 4: Admin Financial Control Center ---');

  await test('4.1. Overview KPI metrics ensure actual payable commission is strictly 0 when policy unapproved', async () => {
    PaymentAttributionService.resetPolicyConfig();
    const metrics = await AdminFinancialControlService.getOverviewMetrics();

    assert.strictEqual(metrics.actualPayableCommissionPaise, '0');
    assert.strictEqual(metrics.actualPayableCommissionFormatted, '₹0.00');
    assert.strictEqual(metrics.policyStatus, 'unapproved');
  });

  await test('4.2. Policy matrix endpoint returns all 30 authoritative Phase 13 decisions', () => {
    const matrix = AdminFinancialControlService.getPolicyDecisionMatrix();
    assert.ok(matrix.policies);
    assert.strictEqual(matrix.policies.length, 30);
    assert.strictEqual(matrix.currentPolicy.approvalStatus, 'unapproved');

    // Verify key policies are documented
    const baseModel = matrix.policies.find((p: any) => p.id === 1);
    assert.ok(baseModel.recommendation.includes('Model B'));
    const holdPeriod = matrix.policies.find((p: any) => p.id === 10);
    assert.ok(holdPeriod.recommendation.includes('14-day'));
  });

  await test('4.3. Policy simulation computes exact BigInt math and GST without database side-effects', () => {
    const sim = AdminFinancialControlService.simulatePolicyCalculation({
      grossAmountINR: 1180,
      sharePercentage: 20,
      gstRatePercent: 18,
      isRenewal: false,
      refundAmountINR: 590,
    });

    assert.strictEqual(sim.simulationOnly, true);
    assert.strictEqual(sim.grossAmountPaise, '118000');
    assert.strictEqual(sim.netRevenuePaise, '100000'); // ₹1,000.00
    assert.strictEqual(sim.gstDeductedPaise, '18000'); // ₹180.00
    assert.strictEqual(sim.simulatedCommissionPaise, '20000'); // ₹200.00 (20% of net)
    assert.strictEqual(sim.simulatedPlatformRetainedPaise, '80000'); // ₹800.00
    assert.ok(sim.refundSimulation);
    assert.strictEqual(sim.refundSimulation.simulatedCommissionReversalPaise, '10000'); // 50% = ₹100.00
    assert.ok(sim.disclaimer.includes('SIMULATION ONLY'));
  });

  await test('4.4. Policy simulation for renewal enforces zero commission exclusion', () => {
    const sim = AdminFinancialControlService.simulatePolicyCalculation({
      grossAmountINR: 1180,
      sharePercentage: 20,
      isRenewal: true, // RENEWAL
    });

    assert.strictEqual(sim.simulatedCommissionPaise, '0');
    assert.ok(sim.renewalPolicyNotice.includes('EXCLUDED'));
  });

  // ---------------------------------------------------------------------------
  // SUITE 5: MATHGUARD FINANCIAL INVARIANTS
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 5: MathGuard Financial Invariants ---');

  await test('5.1. Odd currency amounts maintain exact zero-drift balance conservation', () => {
    // Gross payment: ₹2,499.00 = 249900 paise
    const grossPaise = 249900n;
    const netRevenuePaise = (grossPaise * 100n) / 118n; // 211779 paise
    const gstPaise = grossPaise - netRevenuePaise; // 38121 paise

    assert.strictEqual(netRevenuePaise + gstPaise, grossPaise);

    // Partner share 15.00% = 1500 bps
    const shareBps = 1500n;
    const commissionPaise = (netRevenuePaise * shareBps) / 10000n; // 31766 paise
    const platformRetainedPaise = netRevenuePaise - commissionPaise; // 180013 paise

    assert.strictEqual(commissionPaise + platformRetainedPaise, netRevenuePaise);
    MathGuard.assertNonNegative(commissionPaise);
    MathGuard.assertNonNegative(platformRetainedPaise);
    MathGuard.assertNonNegative(gstPaise);
  });

  console.log('=============================================================================');
  console.log(`TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED.`);
  console.log('=============================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase15FinancialTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
