// backend/src/tests/financial-policy-governance-persistence-integrity-phase19.test.ts
import assert from 'assert';
import crypto from 'crypto';
import {
  FinancialPolicyGovernanceService,
  CANONICAL_30_POLICIES,
  ReviewerRole,
  PolicyVersionSnapshot,
} from '../services/financial-policy-governance.service';
import { FinancialPolicyRBACService } from '../services/financial-policy-rbac.service';
import {
  InMemoryFinancialPolicyRepository,
  DatabaseFinancialPolicyRepository,
  getFinancialPolicyRepository,
  setFinancialPolicyRepository,
} from '../services/financial-policy-repository';

/**
 * PHASE 19: GOVERNANCE PERSISTENCE, REQUIRED ROLE-COVERAGE INTEGRITY & APPROVAL EVIDENCE HARDENING TEST SUITE
 *
 * Automated verification suite verifying:
 * Suite 1: Required Reviewer Role Coverage vs Quorum Cardinality
 * Suite 2: Reviewer Authorization Evidence & Identity Snapshotting
 * Suite 3: Cryptographic Version Integrity Hashing (SHA-256)
 * Suite 4: Endorsement Invalidation & Immediate Revocation Safety
 * Suite 5: Financial Policy Repository Layer (In-Memory & Database Abstractions)
 * Suite 6: Registry Synchronization & Drift Detection
 * Suite 7: Master Policy Activation Safety Gate & Zero Financial Liability Invariant
 * Suite 8: Separation of Duties & Duplicate Endorsement Protections
 */

async function runPhase19Tests() {
  console.log('=============================================================================');
  console.log('PHASE 19: GOVERNANCE PERSISTENCE, ROLE-COVERAGE & EVIDENCE HARDENING TEST SUITE');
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
  // SUITE 1: REQUIRED REVIEWER ROLE COVERAGE VS QUORUM CARDINALITY
  // ===========================================================================
  console.log('--- SUITE 1: Required Reviewer Role Coverage vs Quorum Cardinality ---');

  await test('1.1. Quorum count alone is insufficient when mandatory roles are missing (2 Finance reviewers on POL-002 stay under_review)', async () => {
    // Reset mock store
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    // POL-002 requires 2 approvals: ['finance_reviewer', 'tax_ca_reviewer']
    const policy = await FinancialPolicyGovernanceService.getPolicyById('POL-002');
    assert.ok(policy, 'POL-002 not found');
    assert.strictEqual(policy.requiredApprovalCount, 2);
    assert.deepStrictEqual(policy.requiredReviewerRoles, ['finance_reviewer', 'tax_ca_reviewer']);

    // Set roles for 2 distinct Finance reviewers
    const finUser1 = 'usr-fin-001';
    const finUser2 = 'usr-fin-002';
    FinancialPolicyRBACService.setMockUserRoles(finUser1, ['finance_reviewer']);
    FinancialPolicyRBACService.setMockUserRoles(finUser2, ['finance_reviewer']);

    // Create draft and submit for review
    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-002',
      configuredValue: 'Test Net Commission Basis v2',
      rationale: 'Updated commission revenue basis with GST exclusion',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Ready for dual review',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Review commenced',
      actorId: finUser1,
      actorRole: 'finance_reviewer',
    });

    // First endorsement: Finance Reviewer 1
    const end1 = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Finance endorsement 1',
      actorId: finUser1,
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(end1.status, 'under_review');
    assert.strictEqual(end1.satisfiedApprovalCount, 1);
    assert.deepStrictEqual(end1.pendingReviewerRoles, ['tax_ca_reviewer']);

    // Second endorsement: Finance Reviewer 2
    // Even though 2 endorsements exist (quorum count = 2/2), tax_ca_reviewer is MISSING!
    const end2 = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Finance endorsement 2 (second finance reviewer)',
      actorId: finUser2,
      actorRole: 'finance_reviewer',
    });

    // In Phase 19, status MUST REMAIN 'under_review' because tax_ca_reviewer is NOT covered!
    assert.strictEqual(
      end2.status,
      'under_review',
      `Expected status to remain 'under_review' due to missing tax_ca_reviewer, but got '${end2.status}'`
    );
    assert.strictEqual(end2.satisfiedApprovalCount, 2);
    assert.deepStrictEqual(end2.pendingReviewerRoles, ['tax_ca_reviewer']);
  });

  await test('1.2. Two-Factor Approval succeeds only when both quorum AND 100% role coverage are satisfied', async () => {
    // Reset mock store
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-fin-003';
    const caUser = 'usr-ca-001';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);
    FinancialPolicyRBACService.setMockUserRoles(caUser, ['tax_ca_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-002',
      configuredValue: 'Approved Net Commission Basis v2',
      rationale: 'Legally and tax compliant model',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Ready for formal dual approval',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Starting review',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // 1st Endorsement: finance_reviewer
    const vAfter1 = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Finance audit passed',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(vAfter1.status, 'under_review');

    // 2nd Endorsement: tax_ca_reviewer -> satisfies remaining role AND quorum (2/2)
    const vAfter2 = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Statutory CA tax audit sign-off complete',
      actorId: caUser,
      actorRole: 'tax_ca_reviewer',
    });

    assert.strictEqual(vAfter2.status, 'approved', `Expected status 'approved' but got '${vAfter2.status}'`);
    assert.strictEqual(vAfter2.satisfiedApprovalCount, 2);
    assert.deepStrictEqual(vAfter2.pendingReviewerRoles, []);

    // Also verify evaluation endpoint
    const evaluation = await FinancialPolicyGovernanceService.evaluateVersionApprovalStatus(
      'POL-002',
      draft.versionNumber
    );
    assert.strictEqual(evaluation.approvalEligible, true);
    assert.strictEqual(evaluation.quorumSatisfied, true);
    assert.strictEqual(evaluation.roleCoverageSatisfied, true);
    assert.deepStrictEqual(evaluation.missingRequiredRoles, []);
  });

  await test('1.3. Executive Approver cannot substitute for statutory tax_ca_reviewer when statutory role is required', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-fin-004';
    const execUser = 'usr-exec-001';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);
    FinancialPolicyRBACService.setMockUserRoles(execUser, ['executive_approver']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-002',
      configuredValue: 'Executive Substitution Test',
      rationale: 'Attempting executive override of statutory CA requirement',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Submit for review',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Start review',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // Finance endorsement
    await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Finance endorsement',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // Executive endorsement
    const vAfterExec = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Executive approval',
      actorId: execUser,
      actorRole: 'executive_approver',
    });

    // Even though 2 endorsements exist (finance + exec), statutory tax_ca_reviewer was NOT covered!
    // Version MUST stay under_review!
    assert.strictEqual(
      vAfterExec.status,
      'under_review',
      'Executive approver must not bypass mandatory statutory tax_ca_reviewer requirement'
    );
    assert.strictEqual(vAfterExec.pendingReviewerRoles.includes('tax_ca_reviewer'), true);
  });

  // ===========================================================================
  // SUITE 2: REVIEWER AUTHORIZATION EVIDENCE & IDENTITY SNAPSHOTTING
  // ===========================================================================
  console.log('\n--- SUITE 2: Reviewer Authorization Evidence & Identity Snapshotting ---');

  await test('2.1. Endorsement captures immutable ReviewerAuthorizationEvidence snapshot', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const caUser = 'usr-ca-audit-01';
    FinancialPolicyRBACService.setMockUserRoles(caUser, ['tax_ca_reviewer']);

    const evidence = await FinancialPolicyRBACService.getReviewerAuthorizationEvidence(
      caUser,
      'tax_ca_reviewer'
    );

    assert.ok(evidence, 'Evidence must be generated');
    assert.strictEqual(evidence.reviewerDesignation, 'Chartered Accountant');
    assert.strictEqual(evidence.reviewerDepartment, 'Tax & Statutory Audit');
    assert.strictEqual(evidence.authorizationSource, 'mock_test_registry');
    assert.ok(evidence.roleAssignmentReference?.includes(caUser));
    assert.ok(evidence.verifiedAt);
  });

  await test('2.2. Endorsement records cryptographic policyVersionHash linking evidence to configuration', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-fin-ev-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-003',
      configuredValue: 'Evidence Link Test Value',
      rationale: 'Checking cryptographic evidence linking',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    assert.ok(draft.versionHash, 'Draft must have versionHash');
    assert.strictEqual(draft.versionHash.length, 64); // SHA-256 hex string

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-003',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-003',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const vEndorsed = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-003',
      versionNumber: draft.versionNumber,
      notes: 'Evidence verified',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const recordedEndorsement = vEndorsed.endorsements?.[0];
    assert.ok(recordedEndorsement, 'Endorsement must exist');
    assert.strictEqual(recordedEndorsement.policyVersionHash, draft.versionHash);
    assert.strictEqual(recordedEndorsement.isValid, true);
    assert.ok(recordedEndorsement.evidence);
    assert.strictEqual(recordedEndorsement.evidence.reviewerDepartment, 'Finance & Operations');
  });

  // ===========================================================================
  // SUITE 3: CRYPTOGRAPHIC VERSION INTEGRITY HASHING (SHA-256)
  // ===========================================================================
  console.log('\n--- SUITE 3: Cryptographic Version Integrity Hashing (SHA-256) ---');

  await test('3.1. computeVersionHash produces deterministic SHA-256 hash over sorted configuration', () => {
    const payload1 = {
      policyId: 'POL-010',
      versionNumber: 2,
      configuredValue: '30 Days Net',
      rationale: 'Regulatory compliance holding period',
      parameters: { holdDays: 30, graceDays: 5 },
      requiredReviewerRoles: ['finance_reviewer', 'legal_reviewer'],
    };

    const payload2 = {
      // Reordered keys in parameters
      policyId: 'POL-010',
      versionNumber: 2,
      configuredValue: '30 Days Net',
      rationale: 'Regulatory compliance holding period',
      parameters: { graceDays: 5, holdDays: 30 },
      requiredReviewerRoles: ['legal_reviewer', 'finance_reviewer'],
    };

    const hash1 = FinancialPolicyGovernanceService.computeVersionHash(payload1);
    const hash2 = FinancialPolicyGovernanceService.computeVersionHash(payload2);

    assert.strictEqual(hash1.length, 64);
    assert.strictEqual(hash1, hash2, 'Hash must be strictly deterministic regardless of parameter key order');
  });

  await test('3.2. Tampered version configuration triggers integrity violation and blocks endorsement', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-fin-tamper-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-002',
      configuredValue: 'Original Safe Value',
      rationale: 'Original rationale',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // Tamper with configuredValue in memory without updating versionHash
    draft.configuredValue = 'TAMPERED_MALICIOUS_VALUE_99_PERCENT_COMMISSION';

    let errorThrown = false;
    try {
      await FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-002',
        versionNumber: draft.versionNumber,
        notes: 'Attempting endorsement on tampered version',
        actorId: finUser,
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(
        err.message.includes('integrity violation') || err.message.includes('does not match recorded hash'),
        `Expected integrity violation error, got: ${err.message}`
      );
    }

    assert.strictEqual(errorThrown, true, 'Tampered version endorsement must be rejected');
  });

  // ===========================================================================
  // SUITE 4: ENDORSEMENT INVALIDATION & IMMEDIATE REVOCATION SAFETY
  // ===========================================================================
  console.log('\n--- SUITE 4: Endorsement Invalidation & Immediate Revocation Safety ---');

  await test('4.1. Endorsement invalidation marks isValid=false and logs invalidationReason', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-fin-inv-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-005',
      configuredValue: 'Hold 45 Days',
      rationale: 'Extended hold period',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-005',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-005',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const vEndorsed = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-005',
      versionNumber: draft.versionNumber,
      notes: 'Initial endorsement',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const endorsementId = vEndorsed.endorsements![0].id;

    // Invalidate the endorsement
    const result = await FinancialPolicyGovernanceService.invalidateEndorsement({
      policyId: 'POL-005',
      versionNumber: draft.versionNumber,
      endorsementId,
      reason: 'Auditor conflict of interest discovered during compliance review',
      actorId: 'sec-admin-01',
      actorRole: 'system_administrator',
    });

    assert.strictEqual(result.invalidatedEndorsement.isValid, false);
    assert.strictEqual(
      result.invalidatedEndorsement.invalidationReason,
      'Auditor conflict of interest discovered during compliance review'
    );
    assert.strictEqual(result.version.satisfiedApprovalCount, 0);
  });

  await test('4.2. Invalidating a required endorsement on an approved version immediately revokes approval to under_review', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    // POL-016 (Minimum Payout Threshold) requires 1 approval: ['finance_reviewer']
    const finUser = 'usr-fin-inv-02';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-016',
      configuredValue: '₹1,000 Minimum Payout Threshold',
      rationale: 'Updated minimum threshold',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-016',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-016',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const vApproved = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-016',
      versionNumber: draft.versionNumber,
      notes: 'Approved single-role policy',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    assert.strictEqual(vApproved.status, 'approved', 'Must be approved after 1 required endorsement');

    const endorsementId = vApproved.endorsements![0].id;

    // Invalidate the endorsement
    const invResult = await FinancialPolicyGovernanceService.invalidateEndorsement({
      policyId: 'POL-016',
      versionNumber: draft.versionNumber,
      endorsementId,
      reason: 'Reviewer credentials expired before sign-off timestamp',
      actorId: 'sec-admin-01',
      actorRole: 'system_administrator',
    });

    assert.strictEqual(invResult.revertedToUnderReview, true);
    assert.strictEqual(invResult.version.status, 'under_review');

    const policy = await FinancialPolicyGovernanceService.getPolicyById('POL-016');
    assert.strictEqual(policy?.status, 'under_review');
  });

  // ===========================================================================
  // SUITE 5: FINANCIAL POLICY REPOSITORY LAYER
  // ===========================================================================
  console.log('\n--- SUITE 5: Financial Policy Repository Layer ---');

  await test('5.1. InMemoryFinancialPolicyRepository executes full query, draft, endorsement, and reset lifecycle', async () => {
    const repo = new InMemoryFinancialPolicyRepository();

    const policies = await repo.getPolicies();
    assert.strictEqual(policies.length, 30);

    const pol001 = await repo.getPolicyById('POL-001');
    assert.ok(pol001);
    assert.strictEqual(pol001.policyKey, 'POL_COMMISSION_BASE_MODEL');

    const versions = await repo.getPolicyVersions('POL-001');
    assert.strictEqual(versions.length, 1);
    assert.ok(versions[0].versionHash);

    const draft = await repo.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Repo Test Draft',
      rationale: 'Testing in-memory repository',
      createdBy: 'user-001',
      actorRole: 'financial_policy_owner',
    });
    assert.strictEqual(draft.versionNumber, 2);

    const afterDraftVersions = await repo.getPolicyVersions('POL-001');
    assert.strictEqual(afterDraftVersions.length, 2);

    // Reset restores clean baseline
    repo.reset();
    const afterResetVersions = await repo.getPolicyVersions('POL-001');
    assert.strictEqual(afterResetVersions.length, 1);
  });

  await test('5.2. DatabaseFinancialPolicyRepository fails closed safely when live schema is unapplied', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();

    // In testing without live DB, getPolicies safely falls back to canonical policies without throwing uncaught errors
    const policies = await dbRepo.getPolicies();
    assert.strictEqual(policies.length, 30);

    const pol = await dbRepo.getPolicyById('POL-001');
    assert.ok(pol);
    assert.strictEqual(pol.id, 'POL-001');
  });

  // ===========================================================================
  // SUITE 6: REGISTRY SYNCHRONIZATION & DRIFT DETECTION
  // ===========================================================================
  console.log('\n--- SUITE 6: Registry Synchronization & Drift Detection ---');

  await test('6.1. synchronizeDatabaseRegistry is idempotent and safe-by-default (unapproved policies = 30)', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    const result = await FinancialPolicyGovernanceService.synchronizeDatabaseRegistry();
    assert.strictEqual(result.syncedCount, 30);
    assert.strictEqual(result.unapprovedPoliciesCount, 30);
    assert.strictEqual(result.driftCount, 0);
  });

  // ===========================================================================
  // SUITE 7: MASTER ACTIVATION SAFETY GATE & ZERO LIABILITY INVARIANT
  // ===========================================================================
  console.log('\n--- SUITE 7: Master Policy Activation Safety Gate & Zero Liability Invariant ---');

  await test('7.1. Master activation gate strictly fails closed with ₹0.00 payable liability', () => {
    const gate = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
    assert.strictEqual(gate.masterPolicyApproved, false);
    assert.strictEqual(gate.commissionActivation, false);
    assert.strictEqual(gate.actualPayablePaise, '0');
    assert.strictEqual(gate.actualPayableFormatted, '₹0.00');
    assert.strictEqual(gate.payoutEnabled, false);
    assert.strictEqual(gate.activationAllowed, false);
    assert.strictEqual(gate.reason, 'POLICY_ACTIVATION_NOT_AUTHORIZED');
    assert.ok(gate.blockingChecklist.some((c) => c.includes('Role Coverage')));
    assert.ok(gate.blockingChecklist.some((c) => c.includes('Authorization Evidence')));
    assert.ok(gate.blockingChecklist.some((c) => c.includes('0063-0069')));
  });

  // ===========================================================================
  // SUITE 8: SEPARATION OF DUTIES & DUPLICATE ENDORSEMENT PROTECTIONS
  // ===========================================================================
  console.log('\n--- SUITE 8: Separation of Duties & Duplicate Endorsement Protections ---');

  await test('8.1. Creator cannot self-approve or endorse their own draft version', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const creatorId = 'usr-creator-fin-01';
    FinancialPolicyRBACService.setMockUserRoles(creatorId, ['finance_reviewer', 'financial_policy_owner']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-012',
      configuredValue: 'Self Approval Test',
      rationale: 'Attempting self-endorsement',
      createdBy: creatorId,
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-012',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: creatorId,
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-012',
      versionNumber: draft.versionNumber,
      notes: 'Start review',
      actorId: 'other-user-01',
      actorRole: 'finance_reviewer',
    });

    let separationErrorThrown = false;
    try {
      await FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-012',
        versionNumber: draft.versionNumber,
        notes: 'Self approval attempt',
        actorId: creatorId,
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      separationErrorThrown = true;
      assert.ok(err.message.includes('Separation of duties violation'));
    }

    assert.strictEqual(separationErrorThrown, true, 'Separation of duties error must be thrown');
  });

  await test('8.2. Same reviewer cannot submit duplicate active endorsements for the same version', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-fin-dup-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Duplicate Test',
      rationale: 'Checking duplicate prevention',
      createdBy: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin-01',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Start review',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'First endorsement',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    let duplicateErrorThrown = false;
    try {
      await FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-001',
        versionNumber: draft.versionNumber,
        notes: 'Second endorsement from same reviewer',
        actorId: finUser,
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      duplicateErrorThrown = true;
      assert.ok(err.message.includes('Duplicate endorsement violation'));
    }

    assert.strictEqual(duplicateErrorThrown, true, 'Duplicate endorsement must be blocked');
  });

  // ===========================================================================
  // SUMMARY
  // ===========================================================================
  console.log('\n=============================================================================');
  console.log(`PHASE 19 TEST SUMMARY: Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
  console.log('=============================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase19Tests().catch((err) => {
  console.error('Fatal Phase 19 test error:', err);
  process.exit(1);
});
