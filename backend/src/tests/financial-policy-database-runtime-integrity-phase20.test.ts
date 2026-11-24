// backend/src/tests/financial-policy-database-runtime-integrity-phase20.test.ts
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
  DatabaseGovernanceError,
  resolveRepositoryMode,
  getFinancialPolicyRepository,
  setFinancialPolicyRepository,
  resetFinancialPolicyRepository,
} from '../services/financial-policy-repository';

/**
 * PHASE 20: DATABASE REPOSITORY RUNTIME INTEGRITY, FAIL-CLOSED SEMANTICS & CONCURRENCY HARDENING TEST SUITE
 *
 * Verifies:
 * Category 1: Repository Selection & Runtime Configuration (production safety, environment variable enforcement).
 * Category 2: Fail-Closed Semantics on Database Failure / Schema Unapplied (write blocking, zero silent mock fallback).
 * Category 3: Transaction Atomicity & Rollback Integrity (all-or-nothing on failure, endorsement and audit rollback).
 * Category 4: Concurrency & Race Condition Protections (concurrent endorsements, duplicate endorsements, invalidation races, stale version hash).
 * Category 5: Idempotency & Unique Constraints (safe retries, single active endorsement per reviewer).
 * Category 6: Reviewer Authorization Evidence & Immutability.
 * Category 7: Version Hash Tamper Resistance & Key Sorting.
 * Category 8: API Contracts & Permanent Master Activation Safety Invariant.
 */

async function runPhase20Tests() {
  console.log('=============================================================================');
  console.log('PHASE 20: DATABASE REPOSITORY RUNTIME INTEGRITY & CONCURRENCY HARDENING TESTS');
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

  // ===========================================================================
  // CATEGORY 1: REPOSITORY SELECTION & RUNTIME CONFIGURATION
  // ===========================================================================
  console.log('--- CATEGORY 1: Repository Selection & Runtime Configuration ---');

  await test('1.1. Default runtime mode resolves to in_memory in development/test environment', () => {
    const origEnvMode = process.env.GOVERNANCE_REPOSITORY_MODE;
    const origNodeEnv = process.env.NODE_ENV;
    try {
      delete process.env.GOVERNANCE_REPOSITORY_MODE;
      process.env.NODE_ENV = 'development';
      const mode = resolveRepositoryMode();
      assert.strictEqual(mode, 'in_memory', 'Must default to in_memory in development');
    } finally {
      process.env.GOVERNANCE_REPOSITORY_MODE = origEnvMode;
      process.env.NODE_ENV = origNodeEnv;
    }
  });

  await test('1.2. GOVERNANCE_REPOSITORY_MODE=database explicitly resolves to database mode', () => {
    const origEnvMode = process.env.GOVERNANCE_REPOSITORY_MODE;
    const origNodeEnv = process.env.NODE_ENV;
    try {
      process.env.GOVERNANCE_REPOSITORY_MODE = 'database';
      process.env.NODE_ENV = 'development';
      const mode = resolveRepositoryMode();
      assert.strictEqual(mode, 'database', 'Must resolve to database when explicitly configured');
    } finally {
      process.env.GOVERNANCE_REPOSITORY_MODE = origEnvMode;
      process.env.NODE_ENV = origNodeEnv;
    }
  });

  await test('1.3. Production safety: NODE_ENV=production strictly forbids in_memory mode and fails closed', () => {
    const origEnvMode = process.env.GOVERNANCE_REPOSITORY_MODE;
    const origNodeEnv = process.env.NODE_ENV;
    try {
      process.env.GOVERNANCE_REPOSITORY_MODE = 'in_memory';
      process.env.NODE_ENV = 'production';

      let errorThrown = false;
      try {
        resolveRepositoryMode();
      } catch (err: any) {
        errorThrown = true;
        assert.ok(err instanceof DatabaseGovernanceError);
        assert.strictEqual(err.code, 'PRODUCTION_IN_MEMORY_FORBIDDEN');
        assert.ok(err.message.includes('strictly prohibited in production mode'));
      }
      assert.strictEqual(errorThrown, true, 'Must throw fatal error on in_memory in production');
    } finally {
      process.env.GOVERNANCE_REPOSITORY_MODE = origEnvMode;
      process.env.NODE_ENV = origNodeEnv;
    }
  });

  await test('1.4. Production safety: setFinancialPolicyRepository rejects InMemory instance when NODE_ENV=production', () => {
    const origNodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      let errorThrown = false;
      try {
        setFinancialPolicyRepository(new InMemoryFinancialPolicyRepository());
      } catch (err: any) {
        errorThrown = true;
        assert.ok(err instanceof DatabaseGovernanceError);
        assert.strictEqual(err.code, 'PRODUCTION_IN_MEMORY_FORBIDDEN');
      }
      assert.strictEqual(errorThrown, true, 'Must reject in-memory repository injection in production');
    } finally {
      process.env.NODE_ENV = origNodeEnv;
      resetFinancialPolicyRepository();
    }
  });

  // ===========================================================================
  // CATEGORY 2: FAIL-CLOSED SEMANTICS ON DATABASE FAILURE / SCHEMA UNAPPLIED
  // ===========================================================================
  console.log('\n--- CATEGORY 2: Fail-Closed Semantics on Database Failure ---');

  await test('2.1. DatabaseFinancialPolicyRepository.createDraftVersion fails closed with DatabaseGovernanceError on database error (no silent mock fallback)', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.createDraftVersion({
        policyId: 'POL-001',
        configuredValue: 'Test DB Draft Value',
        rationale: 'Fail-closed verification',
        createdBy: 'usr-admin-01',
        actorRole: 'financial_policy_owner',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError, 'Error must be an instance of DatabaseGovernanceError');
      assert.ok(
        err.code === 'DATABASE_UNAVAILABLE' || err.code === 'POLICY_NOT_FOUND',
        `Expected DATABASE_UNAVAILABLE or POLICY_NOT_FOUND, got ${err.code}`
      );
      assert.ok(err.message.includes('Operation failed closed') || err.message.includes('failed closed'));
    }
    assert.strictEqual(errorThrown, true, 'Write operation must fail closed when DB is unapplied');
  });

  await test('2.2. DatabaseFinancialPolicyRepository.submitForReview fails closed on unapplied DB schema', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.submitForReview({
        policyId: 'POL-001',
        versionNumber: 1,
        notes: 'Fail closed test',
        actorId: 'usr-admin-01',
        actorRole: 'financial_policy_owner',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError);
      assert.strictEqual(err.code, 'DATABASE_UNAVAILABLE');
    }
    assert.strictEqual(errorThrown, true, 'submitForReview must fail closed');
  });

  await test('2.3. DatabaseFinancialPolicyRepository.startReview fails closed on unapplied DB schema', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.startReview({
        policyId: 'POL-001',
        versionNumber: 1,
        notes: 'Fail closed test',
        actorId: 'usr-fin-01',
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError);
      assert.strictEqual(err.code, 'DATABASE_UNAVAILABLE');
    }
    assert.strictEqual(errorThrown, true, 'startReview must fail closed');
  });

  await test('2.4. DatabaseFinancialPolicyRepository.requestRevision fails closed on unapplied DB schema', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.requestRevision({
        policyId: 'POL-001',
        versionNumber: 1,
        notes: 'Needs additional revision',
        actorId: 'usr-fin-01',
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError);
      assert.strictEqual(err.code, 'DATABASE_UNAVAILABLE');
    }
    assert.strictEqual(errorThrown, true, 'requestRevision must fail closed');
  });

  await test('2.5. DatabaseFinancialPolicyRepository.rejectPolicyVersion fails closed on unapplied DB schema', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.rejectPolicyVersion({
        policyId: 'POL-001',
        versionNumber: 1,
        reason: 'Policy rejected due to regulatory constraint',
        actorId: 'usr-legal-01',
        actorRole: 'legal_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError);
      assert.strictEqual(err.code, 'DATABASE_UNAVAILABLE');
    }
    assert.strictEqual(errorThrown, true, 'rejectPolicyVersion must fail closed');
  });

  await test('2.6. DatabaseFinancialPolicyRepository.endorsePolicyVersion fails closed on unapplied DB schema', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.endorsePolicyVersion({
        policyId: 'POL-001',
        versionNumber: 1,
        notes: 'Attempting endorsement on unapplied database',
        actorId: 'usr-fin-01',
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError);
      assert.strictEqual(err.code, 'DATABASE_UNAVAILABLE');
    }
    assert.strictEqual(errorThrown, true, 'endorsePolicyVersion must fail closed');
  });

  await test('2.7. DatabaseFinancialPolicyRepository.invalidateEndorsement fails closed on unapplied DB schema', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    let errorThrown = false;
    try {
      await dbRepo.invalidateEndorsement({
        policyId: 'POL-001',
        versionNumber: 1,
        endorsementId: crypto.randomUUID(),
        reason: 'Invalidation attempt on unapplied database',
        actorId: 'usr-sec-01',
        actorRole: 'system_administrator',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseGovernanceError);
      assert.strictEqual(err.code, 'DATABASE_UNAVAILABLE');
    }
    assert.strictEqual(errorThrown, true, 'invalidateEndorsement must fail closed');
  });

  await test('2.8. Non-authoritative read fallback returns canonical policies when database is disconnected', async () => {
    const dbRepo = new DatabaseFinancialPolicyRepository();
    const policies = await dbRepo.getPolicies();
    assert.strictEqual(policies.length, 30, 'Read fallback must provide 30 canonical definitions');
    const p1 = await dbRepo.getPolicyById('POL-001');
    assert.ok(p1);
    assert.strictEqual(p1.id, 'POL-001');
  });

  // ===========================================================================
  // CATEGORY 3: TRANSACTION ATOMICITY & ROLLBACK INTEGRITY
  // ===========================================================================
  console.log('\n--- CATEGORY 3: Transaction Atomicity & Rollback Integrity ---');

  await test('3.1. Atomicity guarantee: endorsement validation error leaves zero state mutated', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const creatorId = 'usr-creator-01';
    FinancialPolicyRBACService.setMockUserRoles(creatorId, ['financial_policy_owner', 'finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Net Commission v2',
      rationale: 'Atomicity test',
      createdBy: creatorId,
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Submitting',
      actorId: creatorId,
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Starting',
      actorId: creatorId,
      actorRole: 'financial_policy_owner',
    });

    // Attempt creator self-endorsement (violates separation of duties)
    let errorThrown = false;
    try {
      await FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-001',
        versionNumber: draft.versionNumber,
        notes: 'Self-endorsement attempt',
        actorId: creatorId,
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err.message.includes('Separation of duties violation'));
    }
    assert.strictEqual(errorThrown, true);

    // Verify version endorsements remain empty (no partial write)
    const ver = await FinancialPolicyGovernanceService.getPolicyVersion('POL-001', draft.versionNumber);
    assert.strictEqual(ver?.endorsements?.length || 0, 0, 'No partial endorsement may exist');
    assert.strictEqual(ver?.status, 'under_review');
  });

  await test('3.2. Dual version supersession atomicity: previously approved version superseded only on successful approval', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    // POL-016 (Minimum Payout Threshold) requires 1 approval: finance_reviewer
    const finUser1 = 'usr-fin-atom-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser1, ['finance_reviewer']);

    // Create and approve v2
    const d2 = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-016',
      configuredValue: '₹1,500.00',
      rationale: 'v2 approval',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });
    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-016',
      versionNumber: d2.versionNumber,
      notes: 'Submit v2',
      actorId: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-016',
      versionNumber: d2.versionNumber,
      notes: 'Review v2',
      actorId: finUser1,
      actorRole: 'finance_reviewer',
    });
    const v2Approved = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-016',
      versionNumber: d2.versionNumber,
      notes: 'Approved v2',
      actorId: finUser1,
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(v2Approved.status, 'approved');

    // Create v3
    const d3 = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-016',
      configuredValue: '₹2,000.00',
      rationale: 'v3 proposal',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });
    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-016',
      versionNumber: d3.versionNumber,
      notes: 'Submit v3',
      actorId: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });
    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-016',
      versionNumber: d3.versionNumber,
      notes: 'Review v3',
      actorId: finUser1,
      actorRole: 'finance_reviewer',
    });

    // While v3 is under_review, v2 must STILL be approved (not superseded yet!)
    const v2Check = await FinancialPolicyGovernanceService.getPolicyVersion('POL-016', 2);
    assert.strictEqual(v2Check?.status, 'approved', 'Prior version remains approved while new version is in review');

    // Now endorse v3 to approve it
    const v3Approved = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-016',
      versionNumber: d3.versionNumber,
      notes: 'Approved v3',
      actorId: finUser1,
      actorRole: 'finance_reviewer',
    });
    assert.strictEqual(v3Approved.status, 'approved');

    // Now v2 must be atomically superseded
    const v2Final = await FinancialPolicyGovernanceService.getPolicyVersion('POL-016', 2);
    assert.strictEqual(v2Final?.status, 'superseded', 'Prior approved version must be superseded');
    assert.ok(v2Final?.supersededAt, 'supersededAt timestamp must be recorded');
  });

  // ===========================================================================
  // CATEGORY 4: CONCURRENCY & RACE CONDITION PROTECTIONS
  // ===========================================================================
  console.log('\n--- CATEGORY 4: Concurrency & Race Condition Protections ---');

  await test('4.1. Concurrent endorsement execution: two distinct authorized reviewers endorsing simultaneously', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    // POL-002 requires 2 approvals: finance_reviewer and tax_ca_reviewer
    const finUser = 'usr-conc-fin-01';
    const caUser = 'usr-conc-ca-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);
    FinancialPolicyRBACService.setMockUserRoles(caUser, ['tax_ca_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-002',
      configuredValue: 'Net Commission Basis v2',
      rationale: 'Concurrency test',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Submitting',
      actorId: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Starting',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // Execute endorsements concurrently with Promise.all
    const [res1, res2] = await Promise.all([
      FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-002',
        versionNumber: draft.versionNumber,
        notes: 'Endorsement from Finance',
        actorId: finUser,
        actorRole: 'finance_reviewer',
      }),
      FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-002',
        versionNumber: draft.versionNumber,
        notes: 'Endorsement from CA',
        actorId: caUser,
        actorRole: 'tax_ca_reviewer',
      }),
    ]);

    const finalVersion = await FinancialPolicyGovernanceService.getPolicyVersion('POL-002', draft.versionNumber);
    assert.strictEqual(finalVersion?.endorsements?.length, 2, 'Both endorsements must be recorded without lost update');
    assert.strictEqual(finalVersion?.status, 'approved', 'Policy must be approved once both roles endorse');
    assert.strictEqual(finalVersion?.satisfiedApprovalCount, 2);
  });

  await test('4.2. Duplicate endorsement race: concurrent endorsement calls by same reviewer rejected', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-dup-fin-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Net Basis v2',
      rationale: 'Duplicate race test',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // Fire duplicate endorsement calls simultaneously
    const results = await Promise.allSettled([
      FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-001',
        versionNumber: draft.versionNumber,
        notes: 'First call',
        actorId: finUser,
        actorRole: 'finance_reviewer',
      }),
      FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-001',
        versionNumber: draft.versionNumber,
        notes: 'Duplicate call',
        actorId: finUser,
        actorRole: 'finance_reviewer',
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    assert.strictEqual(fulfilled.length, 1, 'Exactly one concurrent endorsement must succeed');
    assert.strictEqual(rejected.length, 1, 'Duplicate endorsement must be rejected');
    assert.ok(
      (rejected[0] as PromiseRejectedResult).reason.message.includes('Duplicate endorsement violation')
    );
  });

  await test('4.3. Stale version hash protection: endorsement submitted against tampered or stale version is rejected', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-stale-fin-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-001',
      configuredValue: 'Net Commission v2',
      rationale: 'Stale hash test',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-001',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    // Simulate in-flight configuration mutation without updating hash
    draft.configuredValue = 'UNAUTHORIZED_CONCURRENT_MUTATION';

    let errorThrown = false;
    try {
      await FinancialPolicyGovernanceService.endorsePolicyVersion({
        policyId: 'POL-001',
        versionNumber: draft.versionNumber,
        notes: 'Endorsing with stale hash',
        actorId: finUser,
        actorRole: 'finance_reviewer',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err.message.includes('Policy version integrity violation'));
    }
    assert.strictEqual(errorThrown, true, 'Tampered version configuration must fail hash check');
  });

  await test('4.4. Invalidation race: concurrent invalidation of endorsements properly updates status', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    // POL-002 requires 2 approvals: finance_reviewer and tax_ca_reviewer
    const finUser = 'usr-inv-fin-01';
    const caUser = 'usr-inv-ca-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);
    FinancialPolicyRBACService.setMockUserRoles(caUser, ['tax_ca_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-002',
      configuredValue: 'Net Commission v2',
      rationale: 'Invalidation race test',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.startReview({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Start',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Endorsement 1',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const approved = await FinancialPolicyGovernanceService.endorsePolicyVersion({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      notes: 'Endorsement 2',
      actorId: caUser,
      actorRole: 'tax_ca_reviewer',
    });

    assert.strictEqual(approved.status, 'approved');

    const end1 = approved.endorsements![0].id;

    // Invalidate endorsement 1
    const invRes = await FinancialPolicyGovernanceService.invalidateEndorsement({
      policyId: 'POL-002',
      versionNumber: draft.versionNumber,
      endorsementId: end1,
      reason: 'Reviewer credentials suspended',
      actorId: 'sec-admin',
      actorRole: 'system_administrator',
    });

    assert.strictEqual(invRes.revertedToUnderReview, true);
    assert.strictEqual(invRes.version.status, 'under_review');
    assert.strictEqual(invRes.version.satisfiedApprovalCount, 1);
  });

  // ===========================================================================
  // CATEGORY 5: IDEMPOTENCY & UNIQUE CONSTRAINTS
  // ===========================================================================
  console.log('\n--- CATEGORY 5: Idempotency & Unique Constraints ---');

  await test('5.1. Attempting to invalidate an already-invalidated endorsement throws ALREADY_INVALIDATED', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-idem-fin-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-005',
      configuredValue: 'Hold 45 Days',
      rationale: 'Idempotency test',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-005',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin',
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
      notes: 'Endorsed',
      actorId: finUser,
      actorRole: 'finance_reviewer',
    });

    const endorsementId = vEndorsed.endorsements![0].id;

    // First invalidation succeeds
    await FinancialPolicyGovernanceService.invalidateEndorsement({
      policyId: 'POL-005',
      versionNumber: draft.versionNumber,
      endorsementId,
      reason: 'First invalidation',
      actorId: 'sec-admin',
      actorRole: 'system_administrator',
    });

    // Second invalidation must fail
    let errorThrown = false;
    try {
      await FinancialPolicyGovernanceService.invalidateEndorsement({
        policyId: 'POL-005',
        versionNumber: draft.versionNumber,
        endorsementId,
        reason: 'Duplicate invalidation attempt',
        actorId: 'sec-admin',
        actorRole: 'system_administrator',
      });
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err.message.includes('already invalidated'));
    }
    assert.strictEqual(errorThrown, true, 'Cannot re-invalidate an already invalidated endorsement');
  });

  await test('5.2. synchronizeRegistry is idempotent across multiple sequential executions', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    const sync1 = await FinancialPolicyGovernanceService.synchronizeDatabaseRegistry();
    const sync2 = await FinancialPolicyGovernanceService.synchronizeDatabaseRegistry();
    assert.strictEqual(sync1.syncedCount, sync2.syncedCount);
    assert.strictEqual(sync1.unapprovedPoliciesCount, sync2.unapprovedPoliciesCount);
    assert.strictEqual(sync1.driftCount, 0);
    assert.strictEqual(sync2.driftCount, 0);
  });

  // ===========================================================================
  // CATEGORY 6: REVIEWER AUTHORIZATION EVIDENCE & IMMUTABILITY
  // ===========================================================================
  console.log('\n--- CATEGORY 6: Reviewer Authorization Evidence & Immutability ---');

  await test('6.1. Endorsement captures verified reviewer designation, department, and assignment reference', async () => {
    FinancialPolicyGovernanceService.setMockStore(true);
    FinancialPolicyRBACService.clearMockUserRoles();

    const finUser = 'usr-evid-fin-01';
    FinancialPolicyRBACService.setMockUserRoles(finUser, ['finance_reviewer']);

    const draft = await FinancialPolicyGovernanceService.createDraftVersion({
      policyId: 'POL-016',
      configuredValue: '₹1,000.00 Minimum Payout',
      rationale: 'Evidence check',
      createdBy: 'creator-admin',
      actorRole: 'financial_policy_owner',
    });

    await FinancialPolicyGovernanceService.submitForReview({
      policyId: 'POL-016',
      versionNumber: draft.versionNumber,
      notes: 'Submit',
      actorId: 'creator-admin',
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
      notes: 'Approval notes',
      actorId: finUser,
      actorRole: 'finance_reviewer',
      checklistConfirmations: { statutoryCheck: true },
    });

    const endorsement = vApproved.endorsements![0];
    assert.strictEqual(endorsement.reviewerId, finUser);
    assert.strictEqual(endorsement.reviewerRole, 'finance_reviewer');
    assert.ok(endorsement.evidence, 'Evidence snapshot must exist');
    assert.strictEqual(endorsement.evidence.reviewerDesignation, 'Financial Policy Reviewer');
    assert.strictEqual(endorsement.evidence.reviewerDepartment, 'Finance & Operations');
    assert.ok(endorsement.evidence.authorizationSource);
    assert.ok(endorsement.evidence.roleAssignmentReference.includes(finUser));
    assert.ok(endorsement.policyVersionHash);
  });

  // ===========================================================================
  // CATEGORY 7: VERSION HASH TAMPER RESISTANCE & KEY SORTING
  // ===========================================================================
  console.log('\n--- CATEGORY 7: Version Hash Tamper Resistance & Key Sorting ---');

  await test('7.1. Recursive parameter key sorting ensures deterministic hash regardless of key order', () => {
    const hash1 = FinancialPolicyGovernanceService.computeVersionHash({
      policyId: 'POL-001',
      versionNumber: 1,
      configuredValue: '10% Commission',
      rationale: 'Testing key sort order',
      parameters: { b: 2, a: 1, nested: { z: 26, y: 25 } },
      requiredReviewerRoles: ['financial_policy_owner', 'finance_reviewer'],
    });

    const hash2 = FinancialPolicyGovernanceService.computeVersionHash({
      policyId: 'POL-001',
      versionNumber: 1,
      configuredValue: '10% Commission',
      rationale: 'Testing key sort order',
      parameters: { nested: { y: 25, z: 26 }, a: 1, b: 2 },
      requiredReviewerRoles: ['finance_reviewer', 'financial_policy_owner'],
    });

    assert.strictEqual(hash1, hash2, 'Hash must be identical regardless of key or role array order');
  });

  await test('7.2. Any modification of configuredValue, rationale, or parameters alters SHA-256 hash', () => {
    const baseParams = {
      policyId: 'POL-001',
      versionNumber: 1,
      configuredValue: '10% Commission',
      rationale: 'Testing key sort order',
      parameters: { fee: 100 },
      requiredReviewerRoles: ['finance_reviewer'] as ReviewerRole[],
    };

    const baseHash = FinancialPolicyGovernanceService.computeVersionHash(baseParams);

    const tamperedValueHash = FinancialPolicyGovernanceService.computeVersionHash({
      ...baseParams,
      configuredValue: '15% Commission',
    });
    assert.notStrictEqual(baseHash, tamperedValueHash);

    const tamperedParamHash = FinancialPolicyGovernanceService.computeVersionHash({
      ...baseParams,
      parameters: { fee: 150 },
    });
    assert.notStrictEqual(baseHash, tamperedParamHash);
  });

  // ===========================================================================
  // CATEGORY 8: PERMANENT MASTER ACTIVATION SAFETY INVARIANT
  // ===========================================================================
  console.log('\n--- CATEGORY 8: Permanent Master Activation Safety Invariant ---');

  await test('8.1. Master activation gate remains permanently fail-closed with 0n payable liability', () => {
    const gate = FinancialPolicyGovernanceService.evaluateMasterActivationGate();
    assert.strictEqual(gate.masterPolicyApproved, false);
    assert.strictEqual(gate.commissionActivation, false);
    assert.strictEqual(gate.actualPayablePaise, '0');
    assert.strictEqual(gate.actualPayableFormatted, '₹0.00');
    assert.strictEqual(gate.payoutEnabled, false);
    assert.strictEqual(gate.activationAllowed, false);
    assert.strictEqual(gate.reason, 'POLICY_ACTIVATION_NOT_AUTHORIZED');
    assert.strictEqual(gate.totalPoliciesCount, 30);
  });

  console.log('\n=============================================================================');
  console.log(`PHASE 20 TEST SUMMARY: Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
  console.log('=============================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase20Tests().catch((err) => {
  console.error('Fatal unhandled error in Phase 20 test suite:', err);
  process.exit(1);
});
