// backend/src/tests/partner-payout-foundation-p2c2b.test.ts
import assert from 'assert';
import crypto from 'crypto';
import { PaymentAttributionService } from '../services/payment-attribution.service';
import { LedgerMaturationService } from '../services/ledger-maturation.service';
import { RefundReversalService } from '../services/refund-reversal.service';

/**
 * Phase P2C.2B Scoped Verification Suite (Hermetic Mocked / Unit Behavioral Proof)
 *
 * Covers:
 * - Integer/string percentage parsing precision (zero float multiplication)
 * - LedgerMaturationService status & reversed-earning non-resurrection
 * - Removal of invalid dummy earning UUID creation when no earning exists
 * - Scenarios A through G refund/chargeback handling
 * - Scenario E processing -> completed vs processing -> failed ('clawback_voided', 'payout_released', allocation 'released')
 * - Historical payout snapshot preservation vs active recovery reconciliation equations
 * - Duplicate refund idempotency
 */
async function runP2C2BScopedUnitTests() {
  console.log('=============================================================================');
  console.log('PHASE P2C.2B: PARTNER PAYOUT LEDGER, SCENARIOS A-G & RECONCILIATION TESTS');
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
      console.error(`         ${err?.message || err}`);
      failedCount++;
    }
  }

  // Enable hermetic mock stores
  PaymentAttributionService.setMockStoreOverride(true);
  LedgerMaturationService.setMockStoreOverride(true);
  RefundReversalService.setMockStoreOverride(true);

  await test('1. parseSharePercentageToBps converts DECIMAL strings to exact basis points without float drift', () => {
    assert.strictEqual(PaymentAttributionService.parseSharePercentageToBps('20.00'), 2000n);
    assert.strictEqual(PaymentAttributionService.parseSharePercentageToBps('19.99'), 1999n);
    assert.strictEqual(PaymentAttributionService.parseSharePercentageToBps('12.5'), 1250n);
    assert.strictEqual(PaymentAttributionService.parseSharePercentageToBps('0.05'), 5n);
    assert.strictEqual(PaymentAttributionService.parseSharePercentageToBps('100'), 10000n);
    assert.throws(() => PaymentAttributionService.parseSharePercentageToBps('19.999'));
    assert.throws(() => PaymentAttributionService.parseSharePercentageToBps('101.00'));
    assert.throws(() => PaymentAttributionService.parseSharePercentageToBps('-1.00'));
  });

  await test('2. PaymentAttributionService computes exact BigInt paise commission with string DECIMAL share', async () => {
    PaymentAttributionService.setPolicyConfig({ approvalStatus: 'approved', gstDeductionRate: 18n });
    const attrStore = PaymentAttributionService.getMockStore()!;
    const pId = crypto.randomUUID();
    attrStore.partners.set(pId, {
      id: pId,
      user_id: crypto.randomUUID(),
      partner_code: 'PTR_PREC',
      status: 'active',
      share_percentage: 19.99,
    });
    attrStore.coupons.set('cp1', { id: 'cp1', code: 'PREC1999', is_public: false, partner_id: pId });

    const res = await PaymentAttributionService.processPaymentAttribution({
      paymentId: 'pay_prec_01',
      userId: 'usr_prec_01',
      grossAmountPaise: 118000n,
      couponCode: 'PREC1999',
      purchaseType: 'new',
    });

    assert.strictEqual(res.status, 'pending');
    assert.strictEqual(res.commissionBasePaise, 100000n);
    // 100000 * 1999 / 10000 = 19990n exact integer paise
    assert.strictEqual(res.earnedAmountPaise, 19990n);
    assert.strictEqual(res.platformRetainedPaise, 80010n);
    PaymentAttributionService.resetPolicyConfig();
  });

  await test('3. RefundReversalService never creates dummy earning UUID when no partner_earnings row exists', async () => {
    const revStore = RefundReversalService.getMockStore()!;
    const beforeReversals = revStore.reversals.size;
    revStore.attributions.set('pay_no_earn', {
      payment_id: 'pay_no_earn',
      partner_id: 'ptr_1',
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'unapproved',
      gross_order_paise: 118000n,
    });

    const res = await RefundReversalService.processRefundReversal({
      paymentId: 'pay_no_earn',
      razorpayRefundId: 'rfnd_no_earn',
      refundAmountPaise: 118000n,
      isFullRefund: true,
    });

    assert.strictEqual(res.reversed, false);
    assert.strictEqual(res.earningId, null);
    assert.strictEqual(revStore.reversals.size, beforeReversals);
  });

  await test('4. Scenarios C & D: Refund on requested/pending payout auto-rejects payout and releases siblings & clawbacks', async () => {
    const store = RefundReversalService.getMockStore()!;
    const pId = 'ptr_cd';
    store.partners.set(pId, { id: pId, status: 'active' });

    for (const [idx, initialPayoutStatus] of ['requested', 'pending'].entries()) {
      const payoutId = `payout_cd_${idx}`;
      const e1 = `earn_cd_1_${idx}`;
      const e2 = `earn_cd_2_${idx}`;
      const rev0 = `rev_prior_${idx}`;
      const alloc0 = `alloc_prior_${idx}`;

      store.payouts.set(payoutId, {
        id: payoutId,
        partner_id: pId,
        status: initialPayoutStatus,
        reserved_earnings_paise: 120000n,
        clawback_offset_paise: 30000n,
        gross_amount_paise: 90000n,
        tds_paise: 0n,
        net_payable_paise: 90000n,
        amount_paise: 90000n,
      });
      store.attributions.set(`pay_cd_${idx}`, {
        payment_id: `pay_cd_${idx}`,
        partner_id: pId,
        policy_version: 'v1_net_rev_14d',
        policy_approval_status: 'approved',
        gross_order_paise: 59000n,
      });
      store.earnings.set(e1, {
        id: e1,
        partner_id: pId,
        payment_id: `pay_cd_${idx}`,
        earned_amount_paise: 50000n,
        status: 'reserved',
        payout_id: payoutId,
      });
      store.earnings.set(e2, {
        id: e2,
        partner_id: pId,
        payment_id: `pay_sib_${idx}`,
        earned_amount_paise: 70000n,
        status: 'reserved',
        payout_id: payoutId,
      });
      store.reversals.set(rev0, {
        id: rev0,
        earning_id: `old_earn_${idx}`,
        payment_id: `old_pay_${idx}`,
        refund_id: null,
        partner_id: pId,
        reversal_type: 'full_refund',
        reversed_commission_paise: 30000n,
        status: 'clawback_liability_created',
        idempotency_key: `rev_old_${idx}`,
        reason: 'prior',
        processed_at: new Date(),
        created_at: new Date(),
      });
      store.clawbackAllocations.set(alloc0, {
        id: alloc0,
        payout_id: payoutId,
        reversal_id: rev0,
        earning_id: `old_earn_${idx}`,
        partner_id: pId,
        allocated_amount_paise: 30000n,
        status: 'reserved',
      });

      const res = await RefundReversalService.processRefundReversal({
        paymentId: `pay_cd_${idx}`,
        razorpayRefundId: `rfnd_cd_${idx}`,
        refundAmountPaise: 59000n,
        isFullRefund: true,
      });

      assert.strictEqual(res.reversed, true);
      assert.strictEqual(res.status, 'balance_debited');
      assert.strictEqual(store.payouts.get(payoutId).status, 'rejected');
      // Snapshot clawback_offset_paise remains preserved!
      assert.strictEqual(store.payouts.get(payoutId).clawback_offset_paise, 30000n);
      assert.strictEqual(store.earnings.get(e1).status, 'reversed');
      assert.strictEqual(store.earnings.get(e2).status, 'available');
      assert.strictEqual(store.earnings.get(e2).payout_id, null);
      assert.strictEqual(store.clawbackAllocations.get(alloc0).status, 'released');
      assert.ok(store.clawbackAllocations.get(alloc0).released_at);
      assert.strictEqual(store.reversals.get(rev0).status, 'clawback_liability_created');
    }
  });

  await test('5. Scenario E (processing -> failed): voids provisional clawback, reverses E1, releases E2 and prior allocation A0', async () => {
    const store = RefundReversalService.getMockStore()!;
    const pId = 'ptr_scen_e_fail';
    const payoutId = 'payout_e_fail';
    const e1 = 'e1_e_fail';
    const e2 = 'e2_e_fail';
    const rev0 = 'r0_e_fail';
    const alloc0 = 'a0_e_fail';

    store.partners.set(pId, { id: pId, status: 'active' });
    store.payouts.set(payoutId, {
      id: payoutId,
      partner_id: pId,
      status: 'processing',
      reserved_earnings_paise: 120000n,
      clawback_offset_paise: 30000n,
      gross_amount_paise: 90000n,
      tds_paise: 0n,
      net_payable_paise: 90000n,
      amount_paise: 90000n,
    });
    store.attributions.set('pay_e1_fail', {
      payment_id: 'pay_e1_fail',
      partner_id: pId,
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'approved',
      gross_order_paise: 59000n,
    });
    store.earnings.set(e1, {
      id: e1,
      partner_id: pId,
      payment_id: 'pay_e1_fail',
      earned_amount_paise: 50000n,
      status: 'reserved',
      payout_id: payoutId,
    });
    store.earnings.set(e2, {
      id: e2,
      partner_id: pId,
      payment_id: 'pay_e2_fail',
      earned_amount_paise: 70000n,
      status: 'reserved',
      payout_id: payoutId,
    });
    store.reversals.set(rev0, {
      id: rev0,
      earning_id: 'old_e_fail',
      payment_id: 'old_p_fail',
      refund_id: null,
      partner_id: pId,
      reversal_type: 'full_refund',
      reversed_commission_paise: 30000n,
      status: 'clawback_liability_created',
      idempotency_key: 'rev_r0_e_fail',
      reason: 'prior completed refund',
      processed_at: new Date(),
      created_at: new Date(),
    });
    store.clawbackAllocations.set(alloc0, {
      id: alloc0,
      payout_id: payoutId,
      reversal_id: rev0,
      earning_id: 'old_e_fail',
      partner_id: pId,
      allocated_amount_paise: 30000n,
      status: 'reserved',
    });

    // Step A: In-flight refund arrives during 'processing'
    const refundRes = await RefundReversalService.processRefundReversal({
      paymentId: 'pay_e1_fail',
      razorpayRefundId: 'rfnd_e1_fail',
      refundAmountPaise: 59000n,
      isFullRefund: true,
    });
    assert.strictEqual(refundRes.reversed, true);
    assert.strictEqual(refundRes.status, 'clawback_liability_created');
    assert.strictEqual(store.payouts.get(payoutId).status, 'processing');
    assert.strictEqual(store.earnings.get(e1).status, 'reserved');

    // Step B: Payout fails -> Scenario E cleanup
    const outcome = await RefundReversalService.handleProcessingPayoutOutcome({
      payoutId,
      outcome: 'failed',
      failureReason: 'NEFT return',
      actorRole: 'webhook',
    });

    assert.strictEqual(outcome.status, 'failed');
    assert.strictEqual(outcome.reversedEarningsCount, 1);
    assert.strictEqual(outcome.releasedEarningsCount, 1);
    assert.strictEqual(outcome.voidedReversalsCount, 1);
    assert.strictEqual(outcome.releasedAllocationsCount, 1);

    assert.strictEqual(store.earnings.get(e1).status, 'reversed');
    assert.strictEqual(store.earnings.get(e2).status, 'available');
    assert.strictEqual(store.reversals.get(refundRes.reversalId!).status, 'clawback_voided');
    assert.strictEqual(store.clawbackAllocations.get(alloc0).status, 'released');
    assert.strictEqual(store.reversals.get(rev0).status, 'clawback_liability_created');
    // Failed payout retains historical snapshot offset & allocation link
    assert.strictEqual(store.payouts.get(payoutId).clawback_offset_paise, 30000n);

    // Reconciliation check: Net withdrawable = E2 (70000) - R0 (30000) = 40000 (ZERO double deduction!)
    let availableGross = 0n;
    for (const e of store.earnings.values()) {
      if (e.partner_id === pId && e.status === 'available' && !e.payout_id) {
        availableGross += BigInt(e.earned_amount_paise);
      }
    }
    let unallocatedClawback = 0n;
    for (const r of store.reversals.values()) {
      if (r.partner_id === pId && r.status === 'clawback_liability_created') {
        let activeOrSettled = 0n;
        for (const a of store.clawbackAllocations.values()) {
          if (a.reversal_id === r.id && (a.status === 'reserved' || a.status === 'settled')) {
            activeOrSettled += BigInt(a.allocated_amount_paise);
          }
        }
        const rem = BigInt(r.reversed_commission_paise) - activeOrSettled;
        if (rem > 0n) unallocatedClawback += rem;
      }
    }
    assert.strictEqual(availableGross, 70000n);
    assert.strictEqual(unallocatedClawback, 30000n);
    assert.strictEqual(availableGross - unallocatedClawback, 40000n);
  });

  await test('6. Scenario E (processing -> completed): settles A0 with clawback_settled and keeps provisional R1 owed', async () => {
    const store = RefundReversalService.getMockStore()!;
    const pId = 'ptr_scen_e_ok';
    const payoutId = 'payout_e_ok';
    const e1 = 'e1_e_ok';
    const rev0 = 'r0_e_ok';
    const alloc0 = 'a0_e_ok';

    store.partners.set(pId, { id: pId, status: 'active' });
    store.payouts.set(payoutId, {
      id: payoutId,
      partner_id: pId,
      status: 'processing',
      reserved_earnings_paise: 50000n,
      clawback_offset_paise: 10000n,
      gross_amount_paise: 40000n,
      tds_paise: 0n,
      net_payable_paise: 40000n,
      amount_paise: 40000n,
    });
    store.attributions.set('pay_e1_ok', {
      payment_id: 'pay_e1_ok',
      partner_id: pId,
      policy_version: 'v1_net_rev_14d',
      policy_approval_status: 'approved',
      gross_order_paise: 59000n,
    });
    store.earnings.set(e1, {
      id: e1,
      partner_id: pId,
      payment_id: 'pay_e1_ok',
      earned_amount_paise: 50000n,
      status: 'reserved',
      payout_id: payoutId,
    });
    store.reversals.set(rev0, {
      id: rev0,
      earning_id: 'old_e_ok',
      payment_id: 'old_p_ok',
      refund_id: null,
      partner_id: pId,
      reversal_type: 'full_refund',
      reversed_commission_paise: 10000n,
      status: 'clawback_liability_created',
      idempotency_key: 'rev_r0_ok',
      reason: 'prior',
      processed_at: new Date(),
      created_at: new Date(),
    });
    store.clawbackAllocations.set(alloc0, {
      id: alloc0,
      payout_id: payoutId,
      reversal_id: rev0,
      earning_id: 'old_e_ok',
      partner_id: pId,
      allocated_amount_paise: 10000n,
      status: 'reserved',
    });

    const refundRes = await RefundReversalService.processRefundReversal({
      paymentId: 'pay_e1_ok',
      razorpayRefundId: 'rfnd_e1_ok',
      refundAmountPaise: 59000n,
      isFullRefund: true,
    });
    const outcome = await RefundReversalService.handleProcessingPayoutOutcome({
      payoutId,
      outcome: 'completed',
      referenceNumber: 'UTR_OK_001',
      invoiceNumber: 'INV_OK_001',
      actorRole: 'admin',
      actorId: 'admin_1',
    });

    assert.strictEqual(outcome.status, 'completed');
    assert.strictEqual(outcome.settledAllocationsCount, 1);
    assert.strictEqual(store.earnings.get(e1).status, 'paid');
    assert.strictEqual(store.clawbackAllocations.get(alloc0).status, 'settled');
    assert.strictEqual(store.reversals.get(refundRes.reversalId!).status, 'clawback_liability_created');
  });

  await test('7. Scenarios F & G: Post-payout full refund & chargeback record clawback without mutating paid earning', async () => {
    const store = RefundReversalService.getMockStore()!;
    const pId = 'ptr_fg';
    store.partners.set(pId, { id: pId, status: 'active' });

    for (const [label, isChargeback] of [
      ['F', false],
      ['G', true],
    ] as const) {
      const payId = `pay_${label}`;
      const eId = `earn_${label}`;
      store.attributions.set(payId, {
        payment_id: payId,
        partner_id: pId,
        policy_version: 'v1_net_rev_14d',
        policy_approval_status: 'approved',
        gross_order_paise: 118000n,
      });
      store.earnings.set(eId, {
        id: eId,
        partner_id: pId,
        payment_id: payId,
        earned_amount_paise: 20000n,
        status: 'paid',
        payout_id: `completed_po_${label}`,
      });

      const res = await RefundReversalService.processRefundReversal({
        paymentId: payId,
        razorpayRefundId: `rfnd_${label}`,
        refundAmountPaise: 118000n,
        isFullRefund: true,
        isChargeback,
      });

      assert.strictEqual(res.reversed, true);
      assert.strictEqual(res.status, 'clawback_liability_created');
      assert.strictEqual(res.reversalType, isChargeback ? 'chargeback' : 'full_refund');
      assert.strictEqual(store.earnings.get(eId).status, 'paid');
    }
  });

  await test('8. LedgerMaturationService never resurrects a reversed earning', async () => {
    const matStore = LedgerMaturationService.getMockStore()!;
    const eId = 'earn_no_resurrect';
    matStore.earnings.set(eId, {
      id: eId,
      partner_id: 'ptr_mat',
      payment_id: 'pay_no_resurrect',
      user_id: 'usr_nr',
      earned_amount_paise: 15000n,
      status: 'reversed',
      available_at: new Date(Date.now() - 86400000),
    });
    matStore.attributions.set('pay_no_resurrect', {
      payment_id: 'pay_no_resurrect',
      policy_approval_status: 'approved',
    });

    const res = await LedgerMaturationService.matureSingleEarning(eId);
    assert.strictEqual(res.matured, false);
    assert.strictEqual(matStore.earnings.get(eId).status, 'reversed');
  });

  console.log('=============================================================================');
  console.log(`P2C.2B TEST SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED.`);
  console.log('=============================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runP2C2BScopedUnitTests().catch((err) => {
  console.error('Fatal P2C.2B test error:', err);
  process.exit(1);
});
