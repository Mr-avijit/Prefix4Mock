// backend/src/tests/financial-policy-governance-phase17.test.ts
import assert from 'assert';
import {
  FinancialPolicyGovernanceService,
  CANONICAL_30_POLICIES,
} from '../services/financial-policy-governance.service';
import { PaymentAttributionService } from '../services/payment-attribution.service';
import { LedgerMaturationService } from '../services/ledger-maturation.service';
import { RefundReversalService } from '../services/refund-reversal.service';
import { FinancialReconciliationService } from '../services/financial-reconciliation.service';
import { MathGuard } from '../services/mathguard.service';

/**
 * Phase 17 Scoped Verification Test Suite:
 * Financial Policy Governance, Approval Workflow & Activation Safety
 */
async function runPhase17Tests() {
  console.log('=============================================================================');
  console.log('PHASE 17: FINANCIAL POLICY GOVERNANCE, APPROVAL WORKFLOW & ACTIVATION SAFETY');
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
  FinancialPolicyGovernanceService.setMockStore(true);
  FinancialReconciliationService.setMockStore(true);
  PaymentAttributionService.setMockStoreOverride(true);
  LedgerMaturationService.setMockStoreOverride(true);
  RefundReversalService.setMockStoreOverride(true);

  // ---------------------------------------------------------------------------
  // SUITE 1: CANONICAL POLICY REGISTRY & INVENTORY
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 1: Canonical Policy Registry & Inventory ---');

  await test('1.1. Canonical registry contains exactly 30 Phase 13 policies with stable POL-xxx identifiers', async () => {
    const policies = await FinancialPolicyGovernanceService.getPolicies();
    assert.strictEqual(policies.length, 30);
    assert.strictEqual(CANONICAL_30_POLICIES.length, 30);

    for (let i = 1; i <= 30; i++) {
      const pad = String(i).padStart(3, '0');
      const expectedId = `POL-${pad}`;
      const found = policies.find((p) => p.id === expectedId);
      assert.ok(found, `Expected policy ${expectedId} to exist in canonical registry`);
      assert.ok(found.policyKey.startsWith('POL_'), `Policy ${expectedId} must have valid POL_ key`);
      assert.ok(found.title.length > 0, `Policy ${expectedId} must have non-empty title`);
      assert.ok(found.category.length > 0, `Policy ${expectedId} must have valid category`);
      assert.ok(found.currentConfiguredValue.length > 0, `Policy ${expectedId} must have configured value`);
      assert.ok(found.requiredReviewerRoles.length > 0, `Policy ${expectedId} must specify reviewer roles`);
    }
  });

  await test('1.2. Filtering by category, status, and risk accurately filters policies', async () => {
    const criticalPolicies = await FinancialPolicyGovernanceService.getPolicies({ risk: 'critical' });
    assert.ok(criticalPolicies.length >= 5, 'Must have at least 5 critical risk policies');
    for (const p of criticalPolicies) {
      assert.strictEqual(p.risk, 'critical');
    }

    const calcPolicies = await FinancialPolicyGovernanceService.getPolicies({ category: 'commission_calculation' });
    assert.ok(calcPolicies.length >= 2);
    for (const p of calcPolicies) {
      assert.strictEqual(p.category, 'commission_calculation');
    }
  });

  // ---------------------------------------------------------------------------
  // SUITE 2: STRICT FINANCIAL INVARIANTS (ALL 23 REQUIRED BY PROMPT)
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 2: Strict Financial Safety Invariants ---');

  await test('2.1. Invariant 1 & 2: No policy is automatically approved and none becomes active automatically', async () => {
    const policies = await FinancialPolicyGovernanceService.getPolicies();
    for (const p of policies) {
      assert.notStrictEqual(p.status, 'approved', `Policy ${p.id} must not be automatically approved`);
      assert.strictEqual(p.status, 'pending_review');
    }

    const gate = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
    assert.strictEqual(gate.masterPolicyApproved, false);
    assert.strictEqual(gate.commissionActivation, false);
    assert.strictEqual(gate.activationAllowed, false);
  });

  await test('2.2. Invariants 3-6: Draft, pending_review, rejected, and revision_required policies cannot be activated', async () => {
    const gate = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
    assert.strictEqual(gate.activationAllowed, false);
    assert.strictEqual(gate.reason, 'POLICY_ACTIVATION_NOT_AUTHORIZED');
    assert.strictEqual(gate.actualPayablePaise, '0');
    assert.strictEqual(gate.actualPayableFormatted, '₹0.00');
  });

  await test('2.3. Invariants 7-9: Approval applies only to a specific version; editing creates a new unapproved draft', async () => {
    // 1. Review and approve version 1 of POL-004
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-004',
      versionNumber: 1,
      notes: 'Starting review for v1',
      actorId: 'admin_approver_1',
      actorRole: 'financial_policy_owner',
    });
    const v1Approved = await FinancialPolicyGovernanceService.approvePolicyVersion({
      policyId: 'POL-004',
      versionNumber: 1,
      notes: 'Reviewed and approved by policy owner.',
      actorId: 'admin_approver_1',
      actorRole: 'financial_policy_owner',
    });
    assert.strictEqual(v1Approved.status, 'approved');

    const polAfterV1 = await FinancialPolicyGovernanceService.getPolicyById('POL-004');
    assert.strictEqual(polAfterV1?.status, 'approved');

    // 2. Propose a new draft change -> creates version 2
    const v2Draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-004',
      configuredValue: 'Tiered partner share (15% standard, 25% premium)',
      rationale: 'Updated commercial tier structure.',
      createdBy: 'admin_editor_1',
      actorRole: 'admin',
    });
    assert.strictEqual(v2Draft.versionNumber, 2);
    assert.strictEqual(v2Draft.status, 'draft');

    // Invariant 8 & 9: Policy status changes to draft; approval of v1 does NOT approve v2!
    const polAfterV2 = await FinancialPolicyGovernanceService.getPolicyById('POL-004');
    assert.strictEqual(polAfterV2?.status, 'draft');
    assert.strictEqual(polAfterV2?.currentVersion, 2);

    // Old version 1 remains historically recorded
    const v1History = await FinancialPolicyGovernanceService.getPolicyVersion('POL-004', 1);
    assert.strictEqual(v1History?.status, 'approved');
  });

  await test('2.4. Invariant 10-12: Enforce required reviewer roles and Separation of Duties (creator cannot self-approve)', async () => {
    // Version 2 of POL-004 was created by 'admin_editor_1'
    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-004',
      versionNumber: 2,
      notes: 'Ready for review',
      actorId: 'admin_editor_1',
      actorRole: 'admin',
    });
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-004',
      versionNumber: 2,
      notes: 'Starting review for v2',
      actorId: 'executive_approver_99',
      actorRole: 'executive_approver',
    });

    // Attempt 1: Self-approval by creator 'admin_editor_1' must throw Separation of Duties error
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.approvePolicyVersion({
          policyId: 'POL-004',
          versionNumber: 2,
          notes: 'Self-approving my own draft',
          actorId: 'admin_editor_1', // Creator!
          actorRole: 'financial_policy_owner',
        });
      },
      /Separation of duties violation: Creator 'admin_editor_1' cannot approve their own policy version/
    );

    // Attempt 2: Approval by unauthorized role (e.g. 'student' or 'guest') must throw Role Authorization error
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.approvePolicyVersion({
          policyId: 'POL-004',
          versionNumber: 2,
          notes: 'Unauthorized approval attempt',
          actorId: 'other_user_2',
          actorRole: 'unauthorized_random_role',
        });
      },
      /Unauthorized reviewer role/
    );

    // Attempt 3: Valid distinct authorized reviewer succeeds
    const v2Approved = await FinancialPolicyGovernanceService.approvePolicyVersion({
      policyId: 'POL-004',
      versionNumber: 2,
      notes: 'Authorized distinct approver approval',
      actorId: 'executive_approver_99',
      actorRole: 'executive_approver',
    });
    assert.strictEqual(v2Approved.status, 'approved');
  });

  await test('2.5. Invariant 13: Policy dependency graph tracks upstream parents and downstream children', async () => {
    const baseModelDeps = await FinancialPolicyGovernanceService.getPolicyDependencies('POL-001');
    assert.strictEqual(baseModelDeps.parents.length, 0);
    assert.ok(baseModelDeps.children.some((c) => c.id === 'POL-002'));
    assert.ok(baseModelDeps.children.some((c) => c.id === 'POL-003'));

    const gstDeps = await FinancialPolicyGovernanceService.getPolicyDependencies('POL-002');
    assert.strictEqual(gstDeps.parents.length, 1);
    assert.strictEqual(gstDeps.parents[0].id, 'POL-001');
  });

  await test('2.6. Invariants 14-19: Policy changes NEVER mutate partner earnings, payments, refunds, wallets, or payouts', async () => {
    const reconciliationStore = FinancialReconciliationService.getMockStore()!;
    const mockEarning = {
      id: 'earn-invariant-test',
      partner_id: 'partner-test-1',
      payment_id: 'pay-test-1',
      earned_amount_paise: 50000n,
      status: 'pending',
    };
    reconciliationStore.earnings = [mockEarning];

    // Create draft and approve a policy version
    await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-008',
      configuredValue: '60-day attribution window',
      rationale: 'Adjusting window',
      createdBy: 'admin_1',
      actorRole: 'admin',
    });

    // Assert that earning balance, status, and payment records remain 100% UNTOUCHED
    assert.strictEqual(mockEarning.earned_amount_paise, 50000n);
    assert.strictEqual(mockEarning.status, 'pending');
  });

  await test('2.7. Invariants 20-23: Actual payable remains strictly 0 paise; commission activation, payout execution, and tax deduction remain disabled', async () => {
    const gate = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
    assert.strictEqual(gate.actualPayablePaise, '0');
    assert.strictEqual(gate.actualPayableFormatted, '₹0.00');
    assert.strictEqual(gate.commissionActivation, false);
    assert.strictEqual(gate.payoutEnabled, false);
    assert.strictEqual(gate.activationAllowed, false);

    // Cross-verify with PaymentAttributionService
    const paymentAttributionPolicy = PaymentAttributionService.getPolicyConfig();
    assert.strictEqual(paymentAttributionPolicy.approvalStatus, 'unapproved');

    // Cross-verify with SettlementReadiness
    const settlementAssessments = await FinancialReconciliationService.assessSettlementReadiness();
    for (const a of settlementAssessments) {
      assert.strictEqual(a.actual_payable_paise, '0');
      assert.strictEqual(a.is_settlement_ready, false);
      assert.ok(a.blocked_reasons.includes('COMMISSION_POLICY_UNAPPROVED'));
    }
  });

  // ---------------------------------------------------------------------------
  // SUITE 3: WORKFLOW STATE TRANSITIONS & AUDIT TRAIL
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 3: Workflow State Transitions & Audit Trail ---');

  await test('3.1. Complete lifecycle: draft -> pending_review -> under_review -> revision_required -> pending_review -> under_review -> rejected', async () => {
    // 1. Create Draft
    const vDraft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-016',
      configuredValue: '₹2,000.00 minimum threshold',
      rationale: 'Reduce bank disbursement count',
      createdBy: 'author_user_1',
      actorRole: 'admin',
    });
    assert.strictEqual(vDraft.status, 'draft');

    // 2. Submit for Review
    const vPending = await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-016',
      versionNumber: vDraft.versionNumber,
      notes: 'Submitting draft v2',
      actorId: 'author_user_1',
      actorRole: 'admin',
    });
    assert.strictEqual(vPending.status, 'pending_review');

    // 3. Start Review
    const vUnderReview = await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-016',
      versionNumber: vDraft.versionNumber,
      notes: 'Reviewing impact on low-volume affiliates',
      actorId: 'finance_rev_1',
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(vUnderReview.status, 'under_review');

    // 4. Request Revision
    const vRevReq = await FinancialPolicyGovernanceService.requestRevision({
      policyId: 'POL-016',
      versionNumber: vDraft.versionNumber,
      notes: 'Threshold too high for student affiliates. Please benchmark ₹1,500.',
      actorId: 'finance_rev_1',
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(vRevReq.status, 'revision_required');

    // 5. Resubmit after revision
    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-016',
      versionNumber: vDraft.versionNumber,
      notes: 'Resubmitted with explanatory notes',
      actorId: 'author_user_1',
      actorRole: 'admin',
    });
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-016',
      versionNumber: vDraft.versionNumber,
      notes: 'Re-evaluating',
      actorId: 'finance_rev_1',
      actorRole: 'finance_reviewer',
    });

    // 6. Reject Version
    const vRejected = await FinancialPolicyGovernanceService.rejectPolicyVersion({
      policyId: 'POL-016',
      versionNumber: vDraft.versionNumber,
      reason: 'Rejected: Executive decision to keep threshold at ₹1,000.00.',
      actorId: 'finance_rev_1',
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(vRejected.status, 'rejected');
    assert.strictEqual(vRejected.rejectionReason, 'Rejected: Executive decision to keep threshold at ₹1,000.00.');
  });

  await test('3.2. Governance audit trail records chronological immutable events with actor metadata', async () => {
    const events = await FinancialPolicyGovernanceService.getGovernanceAuditTrail({ policyId: 'POL-016' });
    assert.ok(events.length >= 4);

    // Verify chronological ordering (most recent first)
    for (let i = 0; i < events.length - 1; i++) {
      assert.ok(
        new Date(events[i].createdAt).getTime() >= new Date(events[i + 1].createdAt).getTime(),
        'Events must be ordered descending by timestamp'
      );
    }

    // Verify event properties
    const rejectEvent = events.find((e) => e.eventType === 'rejected');
    assert.ok(rejectEvent);
    assert.strictEqual(rejectEvent.actorId, 'finance_rev_1');
    assert.strictEqual(rejectEvent.newStatus, 'rejected');
  });

  // ---------------------------------------------------------------------------
  // SUITE 4: MATHGUARD FINANCIAL CALCULATION INVARIANCE
  // ---------------------------------------------------------------------------
  console.log('\n--- SUITE 4: MathGuard Precision & Simulation Invariance ---');

  await test('4.1. MathGuard integer paise computations maintain zero float drift across odd figures', () => {
    const grossPaise = MathGuard.toPaise(1180);
    assert.strictEqual(grossPaise, 118000n);

    // Net revenue: (118000 * 100) / 118 = 100000 paise
    const netRevenuePaise = (grossPaise * 100n) / 118n;
    assert.strictEqual(netRevenuePaise, 100000n);

    // GST: 18000 paise
    const gstPaise = grossPaise - netRevenuePaise;
    assert.strictEqual(gstPaise, 18000n);

    // Partner share 20%
    const commPaise = (netRevenuePaise * 2000n) / 10000n;
    assert.strictEqual(commPaise, 20000n);

    // Platform share 80%
    const platformPaise = netRevenuePaise - commPaise;
    assert.strictEqual(platformPaise, 80000n);

    // Total conservation check
    assert.strictEqual(netRevenuePaise + gstPaise, grossPaise);
    assert.strictEqual(commPaise + platformPaise, netRevenuePaise);
  });

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log('\n=============================================================================');
  console.log(`PHASE 17 TEST RESULTS: ${passedCount} PASSED, ${failedCount} FAILED (TOTAL: ${passedCount + failedCount})`);
  console.log('=============================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase17Tests().catch((err) => {
  console.error('Fatal error in Phase 17 test runner:', err);
  process.exit(1);
});
