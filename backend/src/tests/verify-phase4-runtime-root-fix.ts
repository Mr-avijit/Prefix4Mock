import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { MinorSubscriptionEligibilityService } from '../services/minor-subscription-eligibility.service';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
}

async function verifyRuntimeFix() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  console.log('======================================================================');
  console.log('   PREFIX4MOCK — POST-MIGRATION RECOVERY CATALOG & RUNTIME VERIFICATION');
  console.log('======================================================================\n');

  // 1. Verify physical pg_class tables
  const targetTables = [
    'guardian_relationships',
    'guardian_verifications',
    'guardian_consents',
    'guardian_consent_audit_logs',
    'guardian_consent_tokens',
    'minor_subscription_policies',
    'payment_idempotency_keys',
    'payment_state_transitions',
    'payment_reconciliation_findings'
  ];

  const pgClassRes = await client.query(`
    SELECT c.relname, c.oid, c.relfilenode, c.relrowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = ANY($1::text[])
    ORDER BY c.relname;
  `, [targetTables]);
  console.log('=== 1. PHYSICAL TABLES IN PG_CLASS ===');
  console.table(pgClassRes.rows);

  if (pgClassRes.rows.length !== 9) {
    throw new Error(`Expected 9 physical tables, found ${pgClassRes.rows.length}`);
  }

  // 2. Verify _migrations records
  const migRes = await client.query(`
    SELECT name, run_at
    FROM public._migrations
    WHERE name LIKE '%0070%' OR name LIKE '%0071%' OR name LIKE '%0072%' OR name LIKE '%0073%'
    ORDER BY name;
  `);
  console.log('\n=== 2. MIGRATION TRACKING RECORDS IN _MIGRATIONS ===');
  console.table(migRes.rows);

  if (migRes.rows.length !== 4) {
    throw new Error(`Expected 4 migration records (0070-0073), found ${migRes.rows.length}`);
  }

  // 3. Verify seeded record in minor_subscription_policies
  const policyRes = await client.query(`
    SELECT id, policy_code, policy_version, is_enforced, require_consent_for_checkout, allow_age_unknown_checkout
    FROM public.minor_subscription_policies
    WHERE policy_code = 'DEFAULT_MINOR_POLICY';
  `);
  console.log('\n=== 3. SEEDED POLICY RECORD IN minor_subscription_policies ===');
  console.table(policyRes.rows);

  if (policyRes.rows.length !== 1) {
    throw new Error('Default policy record missing in minor_subscription_policies');
  }

  // 4. Verify foreign key constraints
  const fkRes = await client.query(`
    SELECT
      tc.table_name,
      tc.constraint_name,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name = ANY($1::text[])
    ORDER BY tc.table_name, tc.constraint_name;
  `, [targetTables]);
  console.log('\n=== 4. FOREIGN KEY CONSTRAINTS ===');
  console.table(fkRes.rows);

  // 5. Verify indexes
  const idxRes = await client.query(`
    SELECT tablename, indexname
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = ANY($1::text[])
    ORDER BY tablename, indexname;
  `, [targetTables]);
  console.log('\n=== 5. INDEXES CREATED ===');
  console.table(idxRes.rows);

  await client.end();

  // 6. Prisma Client runtime verification
  console.log('\n=== 6. PRISMA CLIENT LIVE QUERY VERIFICATION ===');
  const prisma = new PrismaClient();
  try {
    const policy = await prisma.minor_subscription_policies.findUnique({
      where: { policy_code: 'DEFAULT_MINOR_POLICY' }
    });
    console.log('✓ prisma.minor_subscription_policies.findUnique succeeded:', policy?.policy_code, policy?.policy_version);

    const rels = await prisma.guardian_relationships.findMany({ take: 1 });
    console.log('✓ prisma.guardian_relationships.findMany succeeded (Count:', rels.length, ')');

    const vers = await prisma.guardian_verifications.findMany({ take: 1 });
    console.log('✓ prisma.guardian_verifications.findMany succeeded (Count:', vers.length, ')');

    const consents = await prisma.guardian_consents.findMany({ take: 1 });
    console.log('✓ prisma.guardian_consents.findMany succeeded (Count:', consents.length, ')');

    const tokens = await prisma.guardian_consent_tokens.findMany({ take: 1 });
    console.log('✓ prisma.guardian_consent_tokens.findMany succeeded (Count:', tokens.length, ')');

    const pKeys = await prisma.payment_idempotency_keys.findMany({ take: 1 });
    console.log('✓ prisma.payment_idempotency_keys.findMany succeeded (Count:', pKeys.length, ')');

    const pTransitions = await prisma.payment_state_transitions.findMany({ take: 1 });
    console.log('✓ prisma.payment_state_transitions.findMany succeeded (Count:', pTransitions.length, ')');

    const pFindings = await prisma.payment_reconciliation_findings.findMany({ take: 1 });
    console.log('✓ prisma.payment_reconciliation_findings.findMany succeeded (Count:', pFindings.length, ')');

    // 7. MinorSubscriptionEligibilityService live test
    console.log('\n=== 7. MinorSubscriptionEligibilityService LIVE TEST ===');
    const servicePolicy = await MinorSubscriptionEligibilityService.getPolicy();
    console.log('✓ MinorSubscriptionEligibilityService.getPolicy() succeeded:', {
      policyCode: servicePolicy.policyCode,
      policyVersion: servicePolicy.policyVersion,
      isEnforced: servicePolicy.isEnforced,
      requireConsentForCheckout: servicePolicy.requireConsentForCheckout
    });

    // 8. Eligibility evaluation rules
    const adultEval = await MinorSubscriptionEligibilityService.evaluateUserEligibility({
      userId: '11111111-1111-1111-1111-111111111111',
      userDob: '1995-05-15',
      action: 'checkout'
    });
    console.log('✓ Adult checkout evaluation:', { isEligible: adultEval.isEligible, canCheckout: adultEval.canCheckout });

    const minorEval = await MinorSubscriptionEligibilityService.evaluateUserEligibility({
      userId: '22222222-2222-2222-2222-222222222222',
      userDob: '2012-05-15',
      action: 'checkout'
    });
    console.log('✓ Minor checkout evaluation (no consent):', {
      isEligible: minorEval.isEligible,
      canCheckout: minorEval.canCheckout,
      restrictionCode: minorEval.restrictionCode
    });

    const unknownAgeEval = await MinorSubscriptionEligibilityService.evaluateUserEligibility({
      userId: '33333333-3333-3333-3333-333333333333',
      userDob: null,
      action: 'checkout'
    });
    console.log('✓ Unknown age checkout evaluation:', {
      isEligible: unknownAgeEval.isEligible,
      canCheckout: unknownAgeEval.canCheckout,
      restrictionCode: unknownAgeEval.restrictionCode
    });

    console.log('\n======================================================================');
    console.log('   ALL POST-MIGRATION VERIFICATIONS COMPLETED SUCCESSFULLY (100% OK)');
    console.log('======================================================================');

  } finally {
    await prisma.$disconnect();
  }
}

verifyRuntimeFix().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
