// backend/src/tests/financial-policy-governance-integrity-phase18.test.ts
import assert from 'assert';
import {
  FinancialPolicyGovernanceService,
  CANONICAL_30_POLICIES,
  ReviewerRole,
} from '../services/financial-policy-governance.service';
import { FinancialPolicyRBACService } from '../services/financial-policy-rbac.service';

/**
 * PHASE 18: FINANCIAL POLICY GOVERNANCE INTEGRITY, MULTI-ROLE APPROVAL & RBAC HARDENING TEST SUITE
 *
 * Scoped automated test suite verifying:
 * A. Canonical Registry Integrity & DAG Cycle Detection
 * B. Server-Side RBAC & Separation of Roles
 * C. Multi-Role Approval & Quorum Satisfaction
 * D. Workflow State Machine Strictness
 * E. Immutable Versioning & Zero Endorsement Inheritance
 * F. Transactional Governance Audit Trail
 * G. Permanent Fail-Closed Activation Safety Gate
 */

async function runPhase18Tests() {
  console.log('=============================================================================');
  console.log('PHASE 18: FINANCIAL POLICY GOVERNANCE INTEGRITY & RBAC HARDENING TEST SUITE');
  console.log('=============================================================================\n');

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    return (async () => {
      try {
        await fn();
        console.log(`  [PASS] ${name}`);
        passed++;
      } catch (err: any) {
        console.error(`  [FAIL] ${name}`);
        console.error(`         ${err.message || err}`);
        failed++;
      }
    })();
  }

  // Ensure fresh mock store before testing
  FinancialPolicyGovernanceService.setMockStore(true);
  FinancialPolicyRBACService.clearMockUserRoles();

  // ===========================================================================
  // SUITE 1: CANONICAL REGISTRY INTEGRITY & DAG CYCLE DETECTION
  // ===========================================================================
  console.log('--- SUITE 1: Canonical Registry Integrity & DAG Validation ---');

  await test('1.1. validateCanonicalRegistryIntegrity passes with exactly 30 policies and zero cycles', () => {
    const result = FinancialPolicyGovernanceService.validateCanonicalRegistryIntegrity();
    assert.strictEqual(result.valid, true, `Validation failed: ${result.issues.join('; ')}`);
    assert.strictEqual(result.totalPolicies, 30);
    assert.strictEqual(result.cycleDetected, false);
    assert.strictEqual(result.issues.length, 0);
  });

  await test('1.2. Idempotent synchronizeDatabaseRegistry reports 30 unapproved policies with zero drift', async () => {
    const sync = await FinancialPolicyGovernanceService.synchronizeDatabaseRegistry({ dryRun: true });
    assert.strictEqual(sync.unapprovedPoliciesCount, 30);
    assert.strictEqual(sync.driftCount, 0);
    assert.strictEqual(sync.missingInDb.length, 0);
  });

  await test('1.3. Dependency references correctly point to valid parent and child policies', async () => {
    const deps001 = await FinancialPolicyGovernanceService.getPolicyDependencies('POL-001');
    assert.strictEqual(deps001.parents.length, 0);
    assert.ok(deps001.children.some((c) => c.id === 'POL-002'));
    assert.ok(deps001.children.some((c) => c.id === 'POL-003'));

    const deps002 = await FinancialPolicyGovernanceService.getPolicyDependencies('POL-002');
    assert.strictEqual(deps002.parents.length, 1);
    assert.strictEqual(deps002.parents[0].id, 'POL-001');
  });

  // ===========================================================================
  // SUITE 2: SERVER-SIDE RBAC & ROLE AUTHORIZATION
  // ===========================================================================
  console.log('\n--- SUITE 2: Server-Side RBAC & Role Authorization ---');

  await test('2.1. Unauthenticated or empty identity has zero reviewer roles (fail-closed)', async () => {
    const rolesEmpty = await FinancialPolicyRBACService.getUserReviewerRoles('');
    assert.deepStrictEqual(rolesEmpty, []);
  });

  await test('2.2. Generic admin without reviewer assignment has zero reviewer permissions', async () => {
    const genericAdminId = 'user_generic_admin_99';
    FinancialPolicyRBACService.setMockUserRoles(genericAdminId, []);
    const roles = await FinancialPolicyRBACService.getUserReviewerRoles(genericAdminId);
    assert.strictEqual(roles.length, 0);
    assert.strictEqual(FinancialPolicyRBACService.canCreateDraft(roles), false);
    assert.strictEqual(FinancialPolicyRBACService.canSubmitForReview(roles), false);
    assert.strictEqual(FinancialPolicyRBACService.canStartReview(roles), false);
  });

  await test('2.3. Finance reviewer possesses review and revision rights, but cannot endorse legal-only policy', async () => {
    const financeReviewerId = 'user_finance_rev_01';
    FinancialPolicyRBACService.setMockUserRoles(financeReviewerId, ['finance_reviewer']);
    const roles = await FinancialPolicyRBACService.getUserReviewerRoles(financeReviewerId);

    const pol010 = await FinancialPolicyGovernanceService.getPolicyById('POL-010'); // required: ['finance_reviewer', 'legal_reviewer']
    const pol014 = await FinancialPolicyGovernanceService.getPolicyById('POL-014'); // required: ['legal_reviewer', 'financial_policy_owner']

    // Can endorse POL-010 because finance_reviewer is one of required roles
    const endorsePol010 = FinancialPolicyRBACService.canEndorse(roles, pol010!);
    assert.strictEqual(endorsePol010.authorized, true);
    assert.strictEqual(endorsePol010.matchingRole, 'finance_reviewer');

    // Cannot endorse POL-014 because finance_reviewer is not in required roles
    const endorsePol014 = FinancialPolicyRBACService.canEndorse(roles, pol014!);
    assert.strictEqual(endorsePol014.authorized, false);
  });

  await test('2.4. Executive approver is authorized across review, revision, rejection, and executive sign-off', async () => {
    const execApproverId = 'user_exec_approver_01';
    FinancialPolicyRBACService.setMockUserRoles(execApproverId, ['executive_approver']);
    const roles = await FinancialPolicyRBACService.getUserReviewerRoles(execApproverId);

    const pol001 = await FinancialPolicyGovernanceService.getPolicyById('POL-001');
    const endorseCheck = FinancialPolicyRBACService.canEndorse(roles, pol001!);
    assert.strictEqual(endorseCheck.authorized, true);
    assert.strictEqual(endorseCheck.matchingRole, 'executive_approver');
    assert.strictEqual(FinancialPolicyRBACService.canArchive(roles), true);
  });

  // ===========================================================================
  // SUITE 3: MULTI-ROLE APPROVAL & QUORUM SATISFACTION
  // ===========================================================================
  console.log('\n--- SUITE 3: Multi-Role Approval Quorum & Endorsement Tracking ---');

  await test('3.1. Critical policy (POL-001) requiring 2 endorsements remains under_review after 1 endorsement', async () => {
    // Fresh mock store for policy 001
    FinancialPolicyGovernanceService.setMockStore(true);
    const pol001 = (await FinancialPolicyGovernanceService.getPolicyById('POL-001'))!;
    assert.strictEqual(pol001.requiredApprovalCount, 2);

    // Create a new draft v2
    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Model B Net Rev 18% GST Hardened',
      rationale: 'Audit hardened configuration for Model B',
      createdBy: 'creator_user_1',
      actorRole: 'financial_policy_owner',
    });
    assert.strictEqual(draft.versionNumber, 2);
    assert.strictEqual(draft.status, 'draft');
    assert.strictEqual(draft.endorsements.length, 0);

    // Submit for review
    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-001',
      versionNumber: 2,
      notes: 'Ready for dual review',
      actorId: 'creator_user_1',
      actorRole: 'financial_policy_owner',
    });

    // Start review
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-001',
      versionNumber: 2,
      notes: 'Finance team starting review',
      actorId: 'reviewer_finance_1',
      actorRole: 'finance_reviewer',
    });

    // Endorsement 1: Finance Reviewer
    const afterFirstEndorsement = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-001',
      versionNumber: 2,
      notes: 'Finance calculations verified and approved.',
      actorId: 'reviewer_finance_1',
      actorRole: 'finance_reviewer',
    });

    // CRITICAL ASSERTION: Status MUST REMAIN 'under_review' because requiredApprovalCount = 2!
    assert.strictEqual(afterFirstEndorsement.status, 'under_review');
    assert.strictEqual(afterFirstEndorsement.satisfiedApprovalCount, 1);
    assert.strictEqual(afterFirstEndorsement.endorsements.length, 1);
    assert.strictEqual(afterFirstEndorsement.endorsements[0].reviewerRole, 'finance_reviewer');
  });

  await test('3.2. Same reviewer cannot submit duplicate endorsement for the same version', async () => {
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.endorsePolicyVersion({
          policyId: 'POL-001',
          versionNumber: 2,
          notes: 'Attempting duplicate endorsement by same reviewer.',
          actorId: 'reviewer_finance_1',
          actorRole: 'finance_reviewer',
        });
      },
      /Duplicate endorsement violation/
    );
  });

  await test('3.3. Policy creator cannot endorse or approve their own draft (Separation of Duties)', async () => {
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.endorsePolicyVersion({
          policyId: 'POL-001',
          versionNumber: 2,
          notes: 'Creator trying to self-approve.',
          actorId: 'creator_user_1',
          actorRole: 'financial_policy_owner',
        });
      },
      /Separation of duties violation/
    );
  });

  await test('3.4. Second independent reviewer satisfies quorum, transitioning status to approved', async () => {
    // Endorsement 2: Tax / CA Reviewer
    const fullyApproved = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-001',
      versionNumber: 2,
      notes: 'Chartered Accountant tax statutory compliance confirmed.',
      actorId: 'reviewer_tax_ca_1',
      actorRole: 'tax_ca_reviewer',
    });

    // CRITICAL ASSERTION: Now that 2 independent endorsements are recorded, status transitions to approved!
    assert.strictEqual(fullyApproved.status, 'approved');
    assert.strictEqual(fullyApproved.satisfiedApprovalCount, 2);
    assert.strictEqual(fullyApproved.endorsements.length, 2);

    const pol001Updated = await FinancialPolicyGovernanceService.getPolicyById('POL-001');
    assert.strictEqual(pol001Updated?.status, 'approved');
    assert.strictEqual(pol001Updated?.currentVersion, 2);
  });

  await test('3.5. Creating version 3 generates fresh draft snapshot with zero inherited endorsements', async () => {
    const v3 = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Model B Net Rev v3 draft',
      rationale: 'Testing zero endorsement inheritance',
      createdBy: 'creator_user_2',
      actorRole: 'financial_policy_owner',
    });

    assert.strictEqual(v3.versionNumber, 3);
    assert.strictEqual(v3.status, 'draft');
    assert.strictEqual(v3.endorsements.length, 0); // ZERO INHERITANCE
    assert.strictEqual(v3.satisfiedApprovalCount, 0);

    // Version 2 remains immutably approved in history
    const v2 = await FinancialPolicyGovernanceService.getPolicyVersion('POL-001', 2);
    assert.strictEqual(v2?.status, 'approved');
    assert.strictEqual(v2?.endorsements.length, 2);
  });

  // ===========================================================================
  // SUITE 4: WORKFLOW STATE MACHINE STRICTNESS
  // ===========================================================================
  console.log('\n--- SUITE 4: Workflow State Machine Strictness ---');

  await test('4.1. Cannot endorse or approve a policy version in draft status', async () => {
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.endorsePolicyVersion({
          policyId: 'POL-001',
          versionNumber: 3,
          notes: 'Illegal approval from draft',
          actorId: 'reviewer_finance_2',
          actorRole: 'finance_reviewer',
        });
      },
      /Cannot endorse or approve policy from status 'draft'. Must be 'under_review'./
    );
  });

  await test('4.2. Cannot endorse or approve a policy version directly from pending_review without starting review', async () => {
    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-001',
      versionNumber: 3,
      notes: 'Submitting v3',
      actorId: 'creator_user_2',
      actorRole: 'financial_policy_owner',
    });

    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.endorsePolicyVersion({
          policyId: 'POL-001',
          versionNumber: 3,
          notes: 'Premature approval without start review',
          actorId: 'reviewer_finance_2',
          actorRole: 'finance_reviewer',
        });
      },
      /Cannot endorse or approve policy from status 'pending_review'. Must be 'under_review'./
    );
  });

  await test('4.3. Rejection transitions version to rejected and prevents subsequent endorsements', async () => {
    // Start review first
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-001',
      versionNumber: 3,
      notes: 'Reviewing v3',
      actorId: 'reviewer_finance_2',
      actorRole: 'finance_reviewer',
    });

    // Reject version 3
    const rejectedV3 = await FinancialPolicyGovernanceService.rejectPolicyVersion({
      policyId: 'POL-001',
      versionNumber: 3,
      reason: 'Mathematical formula parameters flawed.',
      actorId: 'reviewer_finance_2',
      actorRole: 'finance_reviewer',
    });

    assert.strictEqual(rejectedV3.status, 'rejected');

    // Attempting endorsement on rejected version must fail
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.endorsePolicyVersion({
          policyId: 'POL-001',
          versionNumber: 3,
          notes: 'Attempting endorsement on rejected version',
          actorId: 'reviewer_tax_ca_2',
          actorRole: 'tax_ca_reviewer',
        });
      },
      /Cannot endorse or approve policy from status 'rejected'/
    );
  });

  await test('4.4. Archival is permitted for rejected versions, but forbidden for approved versions', async () => {
    // Archive rejected version 3
    const archived = await FinancialPolicyGovernanceService.archivePolicyVersion({
      policyId: 'POL-001',
      versionNumber: 3,
      notes: 'Archiving rejected draft v3',
      actorId: 'admin_sys_1',
      actorRole: 'system_administrator',
    });
    assert.strictEqual(archived.status, 'archived');

    // Attempting to archive approved version 2 must be rejected
    await assert.rejects(
      async () => {
        await FinancialPolicyGovernanceService.archivePolicyVersion({
          policyId: 'POL-001',
          versionNumber: 2,
          notes: 'Attempting to archive active approved version',
          actorId: 'admin_sys_1',
          actorRole: 'system_administrator',
        });
      },
      /Cannot archive policy version from status 'approved'/
    );
  });

  // ===========================================================================
  // SUITE 5: TRANSACTIONAL GOVERNANCE AUDIT TRAIL
  // ===========================================================================
  console.log('\n--- SUITE 5: Transactional Governance Audit Trail ---');

  await test('5.1. Every lifecycle transition emits an immutable governance event in reverse chronological order', async () => {
    const events = await FinancialPolicyGovernanceService.getGovernanceAuditTrail({ policyId: 'POL-001' });
    assert.ok(events.length >= 5, `Expected at least 5 governance events, got ${events.length}`);

    // Verify chronological ordering
    for (let i = 0; i < events.length - 1; i++) {
      const t1 = new Date(events[i].createdAt).getTime();
      const t2 = new Date(events[i + 1].createdAt).getTime();
      assert.ok(t1 >= t2, `Events not in descending chronological order: ${t1} < ${t2}`);
    }

    // Verify presence of event types
    const eventTypes = events.map((e) => e.eventType);
    assert.ok(eventTypes.includes('created'));
    assert.ok(eventTypes.includes('submitted_for_review'));
    assert.ok(eventTypes.includes('review_started'));
    assert.ok(eventTypes.includes('endorsed'));
    assert.ok(eventTypes.includes('approved'));
    assert.ok(eventTypes.includes('rejected'));
    assert.ok(eventTypes.includes('archived'));
  });

  // ===========================================================================
  // SUITE 6: PERMANENT MASTER ACTIVATION SAFETY GATE
  // ===========================================================================
  console.log('\n--- SUITE 6: Permanent Master Activation Safety Gate ---');

  await test('6.1. Master Activation Gate permanently returns fail-closed unauthorized with ₹0.00 liability', () => {
    const gate = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
    assert.strictEqual(gate.masterPolicyApproved, false);
    assert.strictEqual(gate.commissionActivation, false);
    assert.strictEqual(gate.activationAllowed, false);
    assert.strictEqual(gate.payoutEnabled, false);
    assert.strictEqual(gate.actualPayablePaise, '0');
    assert.strictEqual(gate.actualPayableFormatted, '₹0.00');
    assert.strictEqual(gate.reason, 'POLICY_ACTIVATION_NOT_AUTHORIZED');
    assert.ok(gate.blockingChecklist.length >= 5);
  });

  // Summary
  console.log('\n=============================================================================');
  console.log(`PHASE 18 TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('=============================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase18Tests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
