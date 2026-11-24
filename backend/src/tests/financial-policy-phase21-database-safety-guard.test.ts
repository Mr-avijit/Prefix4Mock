// backend/src/tests/financial-policy-phase21-database-safety-guard.test.ts
import assert from 'assert';
import {
  validatePhase21DatabaseSafety,
  assertPhase21DatabaseSafety,
  isDisposableTestDatabase,
  isSharedOrRemoteDatabase,
  DatabaseSafetyViolationError,
  parseDatabaseUrl,
} from '../config/phase21-database-guard';

/**
 * PHASE 21: DATABASE SAFETY GUARD VERIFICATION TEST SUITE
 *
 * Verifies that the safety guard strictly prevents connection to:
 * 1. Remote or cloud databases (Supabase, AWS RDS, Neon, etc.)
 * 2. Production or staging environments
 * 3. Default/protected database names ('postgres', 'public', etc.)
 * 4. Databases lacking the explicit 'phase21_test' identifier
 * 5. Runs where PHASE21_DATABASE_TEST_ENABLED is unset
 */

async function runSafetyGuardTests() {
  console.log('=============================================================================');
  console.log('PHASE 21: DATABASE SAFETY GUARD VERIFICATION TEST SUITE');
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

  const VALID_TEST_URL = 'postgresql://test_user:test_pwd@127.0.0.1:5432/prefix4mock_financial_governance_phase21_test';
  const VALID_ENV: Record<string, string | undefined> = {
    PHASE21_DATABASE_TEST_ENABLED: 'true',
    NODE_ENV: 'test',
  };

  // ===========================================================================
  // SUITE 1: EXPLICIT OPT-IN & ENVIRONMENT MODE PROTECTION
  // ===========================================================================
  console.log('--- SUITE 1: Explicit Opt-In & Environment Mode Protection ---');

  await test('1.1. Unset PHASE21_DATABASE_TEST_ENABLED is rejected (OPT_IN_NOT_ENABLED)', () => {
    const res = validatePhase21DatabaseSafety(VALID_TEST_URL, {
      ...VALID_ENV,
      PHASE21_DATABASE_TEST_ENABLED: undefined,
    });
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'OPT_IN_NOT_ENABLED');
    assert.ok(res.rejectionReason?.includes('PHASE21_DATABASE_TEST_ENABLED'));
  });

  await test('1.2. PHASE21_DATABASE_TEST_ENABLED=false is rejected', () => {
    const res = validatePhase21DatabaseSafety(VALID_TEST_URL, {
      ...VALID_ENV,
      PHASE21_DATABASE_TEST_ENABLED: 'false',
    });
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'OPT_IN_NOT_ENABLED');
  });

  await test('1.3. NODE_ENV=production is strictly blocked (PRODUCTION_OR_STAGING_ENVIRONMENT)', () => {
    const res = validatePhase21DatabaseSafety(VALID_TEST_URL, {
      ...VALID_ENV,
      NODE_ENV: 'production',
    });
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'PRODUCTION_OR_STAGING_ENVIRONMENT');
    assert.ok(res.rejectionReason?.includes('production'));
  });

  await test('1.4. NODE_ENV=staging is strictly blocked (PRODUCTION_OR_STAGING_ENVIRONMENT)', () => {
    const res = validatePhase21DatabaseSafety(VALID_TEST_URL, {
      ...VALID_ENV,
      NODE_ENV: 'staging',
    });
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'PRODUCTION_OR_STAGING_ENVIRONMENT');
  });

  // ===========================================================================
  // SUITE 2: HOST ISOLATION & FORBIDDEN CLOUD DOMAINS
  // ===========================================================================
  console.log('\n--- SUITE 2: Host Isolation & Forbidden Cloud Domains ---');

  await test('2.1. Remote Supabase pooler host is strictly rejected (FORBIDDEN_CLOUD_HOST)', () => {
    const remoteUrl = 'postgresql://postgres.ref:secret@aws-0-ap-northeast-1.pooler.supabase.com:5432/prefix4mock_financial_governance_phase21_test';
    const res = validatePhase21DatabaseSafety(remoteUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'REMOTE_HOST_REJECTED');
  });

  await test('2.2. Direct Supabase database host is strictly rejected', () => {
    const remoteUrl = 'postgresql://postgres:secret@db.abcdefgh.supabase.co:5432/prefix4mock_financial_governance_phase21_test';
    const res = validatePhase21DatabaseSafety(remoteUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'REMOTE_HOST_REJECTED');
  });

  await test('2.3. AWS RDS database host is strictly rejected', () => {
    const remoteUrl = 'postgresql://admin:secret@prefix4mock-prod.c3j9k.ap-south-1.rds.amazonaws.com:5432/prefix4mock_financial_governance_phase21_test';
    const res = validatePhase21DatabaseSafety(remoteUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'REMOTE_HOST_REJECTED');
  });

  await test('2.4. Non-local IP address (e.g. 192.168.1.50) is strictly rejected', () => {
    const lanUrl = 'postgresql://admin:secret@192.168.1.50:5432/prefix4mock_financial_governance_phase21_test';
    const res = validatePhase21DatabaseSafety(lanUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'REMOTE_HOST_REJECTED');
  });

  // ===========================================================================
  // SUITE 3: DATABASE NAME VALIDATION & PROTECTED DATABASE NAMES
  // ===========================================================================
  console.log('\n--- SUITE 3: Database Name Validation & Protected Names ---');

  await test('3.1. Protected system database "postgres" is rejected (PROTECTED_DB_NAME_REJECTED)', () => {
    const defaultDbUrl = 'postgresql://postgres:secret@127.0.0.1:5432/postgres';
    const res = validatePhase21DatabaseSafety(defaultDbUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'PROTECTED_DB_NAME_REJECTED');
  });

  await test('3.2. Protected database "production" is rejected', () => {
    const prodDbUrl = 'postgresql://postgres:secret@127.0.0.1:5432/production';
    const res = validatePhase21DatabaseSafety(prodDbUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'PROTECTED_DB_NAME_REJECTED');
  });

  await test('3.3. Database name lacking "phase21_test" identifier is rejected (TEST_IDENTIFIER_MISSING)', () => {
    const genericDbUrl = 'postgresql://postgres:secret@127.0.0.1:5432/prefix4mock_general_db';
    const res = validatePhase21DatabaseSafety(genericDbUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'TEST_IDENTIFIER_MISSING');
  });

  await test('3.4. Missing database name in connection string is rejected', () => {
    const emptyDbUrl = 'postgresql://postgres:secret@127.0.0.1:5432/';
    const res = validatePhase21DatabaseSafety(emptyDbUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, false);
    assert.strictEqual(res.code, 'MISSING_DB_NAME');
  });

  // ===========================================================================
  // SUITE 4: VALID DISPOSABLE DATABASE VERIFICATION & HELPER GUARDS
  // ===========================================================================
  console.log('\n--- SUITE 4: Valid Disposable Database Verification & Helper Guards ---');

  await test('4.1. Local 127.0.0.1 with phase21_test database name is approved (isSafe === true)', () => {
    const res = validatePhase21DatabaseSafety(VALID_TEST_URL, VALID_ENV);
    assert.strictEqual(res.isSafe, true);
    assert.strictEqual(res.host, '127.0.0.1');
    assert.strictEqual(res.port, 5432);
    assert.strictEqual(res.databaseName, 'prefix4mock_financial_governance_phase21_test');
  });

  await test('4.2. Localhost with phase21_test database name is approved', () => {
    const localhostUrl = 'postgresql://postgres:secret@localhost:5432/my_phase21_test_db';
    const res = validatePhase21DatabaseSafety(localhostUrl, VALID_ENV);
    assert.strictEqual(res.isSafe, true);
    assert.strictEqual(res.host, 'localhost');
    assert.strictEqual(res.databaseName, 'my_phase21_test_db');
  });

  await test('4.3. assertPhase21DatabaseSafety throws DatabaseSafetyViolationError on unsafe URL', () => {
    let errorThrown = false;
    try {
      assertPhase21DatabaseSafety('postgresql://postgres:secret@db.supabase.co:5432/postgres', VALID_ENV);
    } catch (err: any) {
      errorThrown = true;
      assert.ok(err instanceof DatabaseSafetyViolationError);
      assert.ok(err.message.includes('[DATABASE SAFETY GUARD]'));
    }
    assert.strictEqual(errorThrown, true);
  });

  await test('4.4. assertPhase21DatabaseSafety does not throw on valid disposable test URL', () => {
    assert.doesNotThrow(() => {
      assertPhase21DatabaseSafety(VALID_TEST_URL, VALID_ENV);
    });
  });

  await test('4.5. isDisposableTestDatabase returns true for valid URL and false for remote URL', () => {
    assert.strictEqual(isDisposableTestDatabase(VALID_TEST_URL, VALID_ENV), true);
    assert.strictEqual(isDisposableTestDatabase('postgresql://admin:secret@remote-server:5432/phase21_test', VALID_ENV), false);
  });

  await test('4.6. isSharedOrRemoteDatabase accurately flags remote cloud hosts', () => {
    assert.strictEqual(isSharedOrRemoteDatabase('postgresql://user:pass@aws-0-ap-northeast-1.pooler.supabase.com:5432/db'), true);
    assert.strictEqual(isSharedOrRemoteDatabase('postgresql://user:pass@127.0.0.1:5432/test_db'), false);
    assert.strictEqual(isSharedOrRemoteDatabase('postgresql://user:pass@localhost:5432/test_db'), false);
  });

  console.log('\n=============================================================================');
  console.log(`SAFETY GUARD TEST SUMMARY: Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
  console.log('=============================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSafetyGuardTests().catch((err) => {
  console.error('Fatal unhandled error in Safety Guard test suite:', err);
  process.exit(1);
});
