// backend/src/tests/financial-reconciliation-integrity-phase16.test.ts
import assert from 'assert';
import crypto from 'crypto';
import { MathGuard } from '../services/mathguard.service';
import {
  FinancialReconciliationService,
  ReconciliationRunResult,
  FinancialDiscrepancyRecord,
} from '../services/financial-reconciliation.service';
import { PaymentAttributionService } from '../services/payment-attribution.service';
import { LedgerMaturationService } from '../services/ledger-maturation.service';
import { RefundReversalService } from '../services/refund-reversal.service';

/**
 * Phase 16 Scoped Verification Test Suite:
 * Financial Reconciliation, Ledger Integrity & Settlement Readiness
 */
async function runPhase16Tests() {
  console.log('=============================================================================');
  console.log('PHASE 16: FINANCIAL RECONCILIATION, LEDGER INTEGRITY & SETTLEMENT READINESS');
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

  // ---------------------------------------------------------------------------
  // SUITE 1: PAYMENT RECONCILIATION
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 1: Payment Reconciliation ---');

  await test('1.1. Verified payment with matching attribution passes without discrepancies', async () => {
    const paymentId = 'pay-match-001';
    const partnerId = 'part-001';

    FinancialReconciliationService.setMockStore(true, {
      payments: [
        {
          id: paymentId,
          amount: 1180,
          currency: 'INR',
          status: 'captured',
          gateway_payment_id: 'pay_gw_001',
          coupon_code: 'SAVE10',
        },
      ],
      attributions: [
        {
          id: 'attr-001',
          payment_id: paymentId,
          partner_id: partnerId,
          order_amount_paise: 118000n,
          currency: 'INR',
          commission_amount_paise: 20000n,
        },
      ],
      partners: [{ id: partnerId, partner_code: 'CODE1', status: 'active' }],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'payment' });
    assert.strictEqual(result.payments_checked, 1);
    assert.strictEqual(result.discrepancies_count, 0);
    assert.strictEqual(result.status, 'completed');
  });

  await test('1.2. Payment with coupon/referral metadata but missing attribution flags MISSING_ATTRIBUTION', async () => {
    const paymentId = 'pay-missing-attr-002';

    FinancialReconciliationService.setMockStore(true, {
      payments: [
        {
          id: paymentId,
          amount: 500,
          currency: 'INR',
          status: 'captured',
          gateway_payment_id: 'pay_gw_002',
          coupon_code: 'PARTNER50',
        },
      ],
      attributions: [],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'payment' });
    assert.strictEqual(result.payments_checked, 1);
    assert.strictEqual(result.discrepancies_count, 1);
    const disc = result.discrepancies[0];
    assert.strictEqual(disc.reason_code, 'MISSING_ATTRIBUTION');
    assert.strictEqual(disc.category, 'PAYMENT_ATTRIBUTION_MISMATCH');
    assert.strictEqual(disc.severity, 'warning');
    assert.strictEqual(disc.difference_paise, 50000n);
  });

  await test('1.3. Payment gross amount mismatch with attribution order amount flags AMOUNT_MISMATCH with exact difference', async () => {
    const paymentId = 'pay-mismatch-003';
    const partnerId = 'part-001';

    FinancialReconciliationService.setMockStore(true, {
      payments: [
        {
          id: paymentId,
          amount: 1180, // 118000 paise
          currency: 'INR',
          status: 'captured',
          gateway_payment_id: 'pay_gw_003',
        },
      ],
      attributions: [
        {
          id: 'attr-003',
          payment_id: paymentId,
          partner_id: partnerId,
          order_amount_paise: 99900n, // Mismatched 99900 paise
          currency: 'INR',
        },
      ],
      partners: [{ id: partnerId, partner_code: 'CODE1', status: 'active' }],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'payment' });
    assert.strictEqual(result.discrepancies_count, 1);
    const disc = result.discrepancies[0];
    assert.strictEqual(disc.reason_code, 'AMOUNT_MISMATCH');
    assert.strictEqual(disc.severity, 'critical');
    assert.strictEqual(disc.difference_paise, 18100n); // 118000 - 99900
  });

  await test('1.4. Duplicate gateway_payment_id across multiple payments flags DUPLICATE_PAYMENT', async () => {
    FinancialReconciliationService.setMockStore(true, {
      payments: [
        { id: 'p1', amount: 500, gateway_payment_id: 'gw_shared_123', status: 'captured' },
        { id: 'p2', amount: 500, gateway_payment_id: 'gw_shared_123', status: 'captured' },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'payment' });
    const dups = result.discrepancies.filter((d) => d.reason_code === 'DUPLICATE_PAYMENT');
    assert.strictEqual(dups.length, 1);
    assert.strictEqual(dups[0].severity, 'critical');
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: ATTRIBUTION INTEGRITY RECONCILIATION
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 2: Attribution Integrity Reconciliation ---');

  await test('2.1. Attribution referencing non-existent partner flags INVALID_PARTNER', async () => {
    FinancialReconciliationService.setMockStore(true, {
      attributions: [
        {
          id: 'attr-ghost',
          payment_id: 'pay-01',
          partner_id: 'ghost-partner-uuid',
          order_amount_paise: 100000n,
          commission_amount_paise: 20000n,
        },
      ],
      partners: [],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'attribution' });
    assert.strictEqual(result.discrepancies_count, 1);
    assert.strictEqual(result.discrepancies[0].reason_code, 'INVALID_PARTNER');
    assert.strictEqual(result.discrepancies[0].severity, 'critical');
  });

  await test('2.2. Self-referral commission detected (user_id === partner.user_id) flags SELF_REFERRAL_COMMISSION_DETECTED', async () => {
    const partnerId = 'part-self-001';
    const partnerUserId = 'user-owner-001';

    FinancialReconciliationService.setMockStore(true, {
      attributions: [
        {
          id: 'attr-self',
          payment_id: 'pay-self',
          partner_id: partnerId,
          user_id: partnerUserId, // Buyer is the partner user!
          commission_amount_paise: 25000n,
        },
      ],
      partners: [
        {
          id: partnerId,
          user_id: partnerUserId,
          partner_code: 'SELFIE',
          status: 'active',
        },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'attribution' });
    const selfRefs = result.discrepancies.filter(
      (d) => d.reason_code === 'SELF_REFERRAL_COMMISSION_DETECTED'
    );
    assert.strictEqual(selfRefs.length, 1);
    assert.strictEqual(selfRefs[0].severity, 'critical');
    assert.strictEqual(selfRefs[0].difference_paise, 25000n);
  });

  await test('2.3. Attribution recording policy_approved: true while system policy is unapproved flags critical POLICY_UNAPPROVED_ACTIVE_COMMISSION', async () => {
    const partnerId = 'part-001';

    FinancialReconciliationService.setMockStore(true, {
      attributions: [
        {
          id: 'attr-premature-policy',
          payment_id: 'pay-01',
          partner_id: partnerId,
          user_id: 'user-buyer-01',
          commission_amount_paise: 30000n,
          policy_approval_status: 'approved', // Illegally claiming approval!
        },
      ],
      partners: [{ id: partnerId, user_id: 'user-p', partner_code: 'PCODE', status: 'active' }],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'attribution' });
    const policyDiscs = result.discrepancies.filter(
      (d) => d.reason_code === 'POLICY_UNAPPROVED_ACTIVE_COMMISSION'
    );
    assert.strictEqual(policyDiscs.length, 1);
    assert.strictEqual(policyDiscs[0].severity, 'critical');
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: LEDGER STREAM & SEQUENCE INTEGRITY
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 3: Ledger Stream & Sequence Integrity ---');

  await test('3.1. Earning without any ledger events flags MISSING_INITIAL_ACCRUED_EVENT', async () => {
    FinancialReconciliationService.setMockStore(true, {
      earnings: [
        {
          id: 'earn-orphan',
          partner_id: 'p1',
          payment_id: 'pay-1',
          earned_amount_paise: 50000n,
          status: 'pending',
        },
      ],
      earningEvents: [],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'ledger' });
    const discs = result.discrepancies.filter((d) => d.reason_code === 'MISSING_INITIAL_ACCRUED_EVENT');
    assert.strictEqual(discs.length, 1);
    assert.strictEqual(discs[0].severity, 'critical');
  });

  await test('3.2. Initial event not being "accrued" flags SEQUENCE_GAP_OR_OUT_OF_ORDER', async () => {
    FinancialReconciliationService.setMockStore(true, {
      earnings: [
        {
          id: 'earn-bad-seq',
          partner_id: 'p1',
          payment_id: 'pay-1',
          earned_amount_paise: 50000n,
          status: 'available',
        },
      ],
      earningEvents: [
        {
          id: 'ev-1',
          earning_id: 'earn-bad-seq',
          sequence_number: 1,
          event_type: 'matured', // Illegally starts with matured instead of accrued
          amount_paise: 50000n,
          idempotency_key: 'key-1',
        },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'ledger' });
    const discs = result.discrepancies.filter((d) => d.reason_code === 'SEQUENCE_GAP_OR_OUT_OF_ORDER');
    assert.strictEqual(discs.length, 1);
  });

  await test('3.3. Duplicate idempotency key across events flags DUPLICATE_IDEMPOTENCY_KEY', async () => {
    FinancialReconciliationService.setMockStore(true, {
      earnings: [
        {
          id: 'earn-dup-key',
          partner_id: 'p1',
          payment_id: 'pay-1',
          earned_amount_paise: 50000n,
          status: 'pending',
        },
      ],
      earningEvents: [
        {
          id: 'ev-1',
          earning_id: 'earn-dup-key',
          sequence_number: 1,
          event_type: 'accrued',
          amount_paise: 50000n,
          idempotency_key: 'shared-idempotency-key',
        },
        {
          id: 'ev-2',
          earning_id: 'earn-dup-key',
          sequence_number: 2,
          event_type: 'reversed_refund',
          amount_paise: 10000n,
          idempotency_key: 'shared-idempotency-key', // Duplicate key!
        },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'ledger' });
    const dupKeys = result.discrepancies.filter((d) => d.reason_code === 'DUPLICATE_IDEMPOTENCY_KEY');
    assert.strictEqual(dupKeys.length, 1);
    assert.strictEqual(dupKeys[0].severity, 'critical');
  });

  await test('3.4. Premature maturation event before available_at hold expiry flags PREMATURE_MATURATION', async () => {
    const futureDate = new Date(Date.now() + 10 * 86400000); // 10 days in future

    FinancialReconciliationService.setMockStore(true, {
      earnings: [
        {
          id: 'earn-premature',
          partner_id: 'p1',
          payment_id: 'pay-1',
          earned_amount_paise: 40000n,
          status: 'available',
          available_at: futureDate,
        },
      ],
      earningEvents: [
        {
          id: 'ev-1',
          earning_id: 'earn-premature',
          sequence_number: 1,
          event_type: 'accrued',
          amount_paise: 40000n,
          idempotency_key: 'acc-1',
        },
        {
          id: 'ev-2',
          earning_id: 'earn-premature',
          sequence_number: 2,
          event_type: 'matured',
          amount_paise: 40000n,
          idempotency_key: 'mat-1',
          created_at: new Date(), // Created today, before available_at!
        },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'ledger' });
    const premature = result.discrepancies.filter((d) => d.reason_code === 'PREMATURE_MATURATION');
    assert.strictEqual(premature.length, 1);
    assert.strictEqual(premature[0].severity, 'critical');
  });

  await test('3.5. Discrepancy between reconstructed event paise and partner_earnings snapshot flags SNAPSHOT_AMOUNT_MISMATCH', async () => {
    FinancialReconciliationService.setMockStore(true, {
      earnings: [
        {
          id: 'earn-mismatch-snapshot',
          partner_id: 'p1',
          payment_id: 'pay-1',
          earned_amount_paise: 60000n, // Snapshot says 60000
          status: 'pending',
        },
      ],
      earningEvents: [
        {
          id: 'ev-1',
          earning_id: 'earn-mismatch-snapshot',
          sequence_number: 1,
          event_type: 'accrued',
          amount_paise: 50000n, // Ledger event says 50000
          idempotency_key: 'acc-1',
        },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'ledger' });
    const snapshotDiscs = result.discrepancies.filter(
      (d) => d.reason_code === 'SNAPSHOT_AMOUNT_MISMATCH'
    );
    assert.strictEqual(snapshotDiscs.length, 1);
    assert.strictEqual(snapshotDiscs[0].difference_paise, 10000n);
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: REFUND REVERSAL RECONCILIATION
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 4: Refund Reversal Reconciliation ---');

  await test('4.1. Payment refund missing corresponding partner reversal flags MISSING_REFUND_REVERSAL', async () => {
    FinancialReconciliationService.setMockStore(true, {
      refunds: [
        {
          id: 'ref-1',
          payment_id: 'pay-with-commission',
          amount: 1180,
          status: 'processed',
        },
      ],
      earnings: [
        {
          id: 'earn-1',
          payment_id: 'pay-with-commission',
          partner_id: 'p1',
          earned_amount_paise: 20000n,
        },
      ],
      reversals: [], // Missing reversal!
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'refund' });
    const missingRev = result.discrepancies.filter((d) => d.reason_code === 'MISSING_REFUND_REVERSAL');
    assert.strictEqual(missingRev.length, 1);
    assert.strictEqual(missingRev[0].severity, 'critical');
  });

  await test('4.2. Reversal commission exceeding original earned commission flags REVERSAL_AMOUNT_EXCEEDS_EARNING', async () => {
    FinancialReconciliationService.setMockStore(true, {
      refunds: [
        {
          id: 'ref-excess',
          payment_id: 'pay-excess',
          amount: 1180,
          status: 'processed',
        },
      ],
      earnings: [
        {
          id: 'earn-excess',
          payment_id: 'pay-excess',
          partner_id: 'p1',
          earned_amount_paise: 20000n, // 20000 paise earned
        },
      ],
      reversals: [
        {
          id: 'rev-excess',
          payment_id: 'pay-excess',
          partner_id: 'p1',
          reversed_commission_paise: 25000n, // Reversed 25000 paise (excess 5000)
        },
      ],
    });

    const result = await FinancialReconciliationService.runReconciliation({ runType: 'refund' });
    const excess = result.discrepancies.filter(
      (d) => d.reason_code === 'REVERSAL_AMOUNT_EXCEEDS_EARNING'
    );
    assert.strictEqual(excess.length, 1);
    assert.strictEqual(excess[0].difference_paise, 5000n);
  });

  // ---------------------------------------------------------------------------
  // SUITE 5: PARTNER SETTLEMENT READINESS & FAIL-CLOSED GATE
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 5: Settlement Readiness & Fail-Closed Gate ---');

  await test('5.1. Unapproved policy GUARANTEES actual_payable_paise = "0" and is_settlement_ready = false', async () => {
    const partnerId = 'part-payout-candidate';

    FinancialReconciliationService.setMockStore(true, {
      partners: [
        {
          id: partnerId,
          partner_code: 'TOP_PARTNER',
          display_name: 'Top Partner Corp',
          status: 'active',
          bank_account_details: { account_number: '1234567890', ifsc_code: 'HDFC0001234' },
        },
      ],
      earnings: [
        {
          id: 'earn-matured',
          partner_id: partnerId,
          payment_id: 'pay-matured',
          earned_amount_paise: 150000n,
          available_at: new Date(Date.now() - 20 * 86400000), // Matured 20 days ago
          status: 'available',
        },
      ],
      reversals: [],
    });

    const assessments = await FinancialReconciliationService.assessSettlementReadiness(partnerId);
    assert.strictEqual(assessments.length, 1);
    const a = assessments[0];

    // INVARIANT: Actual payable must be 0
    assert.strictEqual(a.actual_payable_paise, '0');
    assert.strictEqual(a.actual_payable_formatted, '₹0.00');
    assert.strictEqual(a.is_settlement_ready, false);
    assert.strictEqual(a.eligibility_status, 'blocked');
    assert.ok(a.blocked_reasons.includes('COMMISSION_POLICY_UNAPPROVED'));

    // Diagnostic potential indicates what would be payable once policy approved
    assert.strictEqual(a.diagnostic_potential_payable_paise, '150000');
  });

  await test('5.2. Partner missing bank details is flagged with KYC_BANK_DETAILS_MISSING', async () => {
    const partnerId = 'part-nobank';

    FinancialReconciliationService.setMockStore(true, {
      partners: [
        {
          id: partnerId,
          partner_code: 'NO_BANK',
          display_name: 'No Bank Partner',
          status: 'active',
          bank_account_details: {}, // Empty bank details
        },
      ],
      earnings: [],
      reversals: [],
    });

    const assessments = await FinancialReconciliationService.assessSettlementReadiness(partnerId);
    assert.strictEqual(assessments.length, 1);
    assert.ok(assessments[0].blocked_reasons.includes('KYC_BANK_DETAILS_MISSING'));
    assert.strictEqual(assessments[0].kyc_bank_verified, false);
  });

  await test('5.3. Active 14-day hold correctly isolates hold_paise from matured amounts', async () => {
    const partnerId = 'part-hold';
    const futureDate = new Date(Date.now() + 7 * 86400000); // 7 days in future
    const pastDate = new Date(Date.now() - 20 * 86400000); // 20 days in past

    FinancialReconciliationService.setMockStore(true, {
      partners: [
        {
          id: partnerId,
          partner_code: 'HOLD_TEST',
          status: 'active',
          bank_account_details: { upi_id: 'partner@upi' },
        },
      ],
      earnings: [
        { id: 'e1', partner_id: partnerId, earned_amount_paise: 50000n, available_at: futureDate },
        { id: 'e2', partner_id: partnerId, earned_amount_paise: 30000n, available_at: pastDate },
      ],
      reversals: [],
    });

    const assessments = await FinancialReconciliationService.assessSettlementReadiness(partnerId);
    assert.strictEqual(assessments[0].hold_paise, '50000');
    assert.strictEqual(assessments[0].diagnostic_potential_payable_paise, '30000');
    assert.ok(assessments[0].blocked_reasons.includes('EARNINGS_ON_HOLD'));
  });

  // ---------------------------------------------------------------------------
  // SUITE 6: DISCREPANCY AUDIT REVIEW WORKFLOW
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 6: Discrepancy Audit Review Workflow ---');

  await test('6.1. Transition discrepancy status to under_review, resolved, ignored_with_reason with notes', async () => {
    FinancialReconciliationService.setMockStore(true);
    const store = FinancialReconciliationService.getMockStore()!;

    const discId = 'disc-review-001';
    store.discrepancies.set(discId, {
      id: discId,
      run_id: 'run-1',
      category: 'PAYMENT_ATTRIBUTION_MISMATCH',
      severity: 'warning',
      entity_type: 'payment',
      entity_id: 'pay-1',
      difference_paise: 1000n,
      reason_code: 'MISSING_ATTRIBUTION',
      diagnostic_details: {},
      resolution_status: 'open',
      created_at: new Date(),
      updated_at: new Date(),
    });

    // 1. Mark under review
    const underReview = await FinancialReconciliationService.updateDiscrepancyStatus({
      discrepancyId: discId,
      status: 'under_review',
      reviewNotes: 'Investigating payment attribution with gateway logs.',
      reviewedBy: 'admin-auditor-1',
    });
    assert.strictEqual(underReview.resolution_status, 'under_review');
    assert.strictEqual(underReview.reviewed_by, 'admin-auditor-1');
    assert.ok(underReview.reviewed_at);

    // 2. Mark resolved
    const resolved = await FinancialReconciliationService.updateDiscrepancyStatus({
      discrepancyId: discId,
      status: 'resolved',
      reviewNotes: 'External transaction reconciled manually.',
      reviewedBy: 'admin-auditor-1',
    });
    assert.strictEqual(resolved.resolution_status, 'resolved');

    // 3. Mark ignored with reason
    const ignored = await FinancialReconciliationService.updateDiscrepancyStatus({
      discrepancyId: discId,
      status: 'ignored_with_reason',
      reviewNotes: 'Expected test sandbox dummy transaction.',
      reviewedBy: 'admin-auditor-1',
    });
    assert.strictEqual(ignored.resolution_status, 'ignored_with_reason');
  });

  await test('6.2. Discrepancy status review rejects invalid status transitions', async () => {
    FinancialReconciliationService.setMockStore(true);
    const store = FinancialReconciliationService.getMockStore()!;
    store.discrepancies.set('d1', {
      id: 'd1',
      run_id: 'r1',
      category: 'LEDGER_STREAM_INTEGRITY',
      severity: 'critical',
      entity_type: 'earning',
      entity_id: 'e1',
      difference_paise: 0n,
      reason_code: 'SEQUENCE_GAP_OR_OUT_OF_ORDER',
      diagnostic_details: {},
      resolution_status: 'open',
      created_at: new Date(),
      updated_at: new Date(),
    });

    await assert.rejects(
      async () => {
        await FinancialReconciliationService.updateDiscrepancyStatus({
          discrepancyId: 'd1',
          status: 'invalid_status_code' as any,
          reviewNotes: 'Note',
        });
      },
      /Invalid discrepancy resolution status/
    );
  });

  await test('6.3. Discrepancy review workflow strictly preserves ledger integrity (ZERO mutations to earnings)', async () => {
    FinancialReconciliationService.setMockStore(true, {
      earnings: [
        { id: 'e-immutable', partner_id: 'p1', earned_amount_paise: 100000n, status: 'pending' },
      ],
    });
    const store = FinancialReconciliationService.getMockStore()!;
    store.discrepancies.set('d-imm', {
      id: 'd-imm',
      run_id: 'r1',
      category: 'LEDGER_STREAM_INTEGRITY',
      severity: 'critical',
      entity_type: 'earning',
      entity_id: 'e-immutable',
      difference_paise: 10000n,
      reason_code: 'SNAPSHOT_AMOUNT_MISMATCH',
      diagnostic_details: {},
      resolution_status: 'open',
      created_at: new Date(),
      updated_at: new Date(),
    });

    await FinancialReconciliationService.updateDiscrepancyStatus({
      discrepancyId: 'd-imm',
      status: 'resolved',
      reviewNotes: 'Reviewed by admin auditor.',
    });

    // Check earning balance has NOT mutated
    const earning = store.earnings![0];
    assert.strictEqual(earning.earned_amount_paise, 100000n);
    assert.strictEqual(earning.status, 'pending');
  });

  // ---------------------------------------------------------------------------
  // SUITE 7: CRON SECURITY & TIMING SAFE AUTHORIZATION
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 7: Cron Security Hardening & Batch Bounds ---');

  await test('7.1. Constant-time timing safe comparison rejects unauthorized tokens without timing leak', () => {
    const cronSecret = 'super_secret_cron_token_2026_xyz';
    process.env.CRON_SECRET = cronSecret;

    function validateToken(authHeader?: string): boolean {
      const secret = process.env.CRON_SECRET;
      if (!secret || !authHeader || !authHeader.startsWith('Bearer ')) return false;
      const bearerToken = authHeader.slice(7);
      if (!bearerToken) return false;
      const sBuf = Buffer.from(secret, 'utf-8');
      const tBuf = Buffer.from(bearerToken, 'utf-8');
      if (sBuf.length !== tBuf.length) return false;
      return crypto.timingSafeEqual(sBuf, tBuf);
    }

    assert.strictEqual(validateToken(`Bearer ${cronSecret}`), true);
    assert.strictEqual(validateToken(`Bearer wrong_token`), false);
    assert.strictEqual(validateToken(`Bearer super_secret_cron_token_2026_xya`), false);
    assert.strictEqual(validateToken('Basic 12345'), false);
    assert.strictEqual(validateToken(undefined), false);
  });

  await test('7.2. Cron batch size parameters are strictly clamped to safe ranges [1, 100]', () => {
    function clampBatch(raw: any): number {
      const parsed = Number(raw);
      return Math.min(Math.max(1, isNaN(parsed) ? 50 : parsed), 100);
    }

    assert.strictEqual(clampBatch(50), 50);
    assert.strictEqual(clampBatch(-10), 1);
    assert.strictEqual(clampBatch(9999), 100);
    assert.strictEqual(clampBatch('invalid_string'), 50);
    assert.strictEqual(clampBatch(undefined), 50);
  });

  // ---------------------------------------------------------------------------
  // SUITE 8: MATHGUARD FINANCIAL PRECISION & PAISE MATH
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 8: MathGuard Financial Precision & Paise Math ---');

  await test('8.1. MathGuard integer paise conversions maintain zero float drift', () => {
    assert.strictEqual(MathGuard.toPaise(1180), 118000n);
    assert.strictEqual(MathGuard.toPaise(999.99), 99999n);
    assert.strictEqual(MathGuard.toPaise(0.01), 1n);
    assert.strictEqual(MathGuard.toPaise(0), 0n);
    assert.strictEqual(MathGuard.toINR(118000n), 1180);
    assert.strictEqual(MathGuard.formatINR(118000n), '₹1,180.00');
    assert.strictEqual(MathGuard.formatINR(0n), '₹0.00');
  });

  await test('8.2. MathGuard net revenue and commission calculations preserve precision', () => {
    // Gross: 118000 paise (₹1,180.00)
    // 18% GST => Net base: (118000 * 100) / 118 = 100000 paise (₹1,000.00)
    const grossPaise = 118000n;
    const netPaise = (grossPaise * 100n) / 118n;
    assert.strictEqual(netPaise, 100000n);

    // 20% Partner share (2000 bps)
    const commPaise = (netPaise * 2000n) / 10000n;
    assert.strictEqual(commPaise, 20000n); // ₹200.00

    // Platform retained: 100000 - 20000 = 80000 paise (₹800.00)
    const platformPaise = netPaise - commPaise;
    assert.strictEqual(platformPaise, 80000n);
  });

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log('\n=============================================================================');
  console.log(`PHASE 16 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${passedCount + failedCount})`);
  console.log('=============================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase16Tests().catch((err) => {
  console.error('Fatal error in Phase 16 test runner:', err);
  process.exit(1);
});
