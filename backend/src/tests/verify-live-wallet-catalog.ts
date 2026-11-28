import { Client } from 'pg';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
}

async function verifyCatalog() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();
  console.log('Connected to PostgreSQL for physical catalog verification.\n');

  // 1. Table existence & OID / relfilenode
  const tablesRes = await client.query(`
    SELECT c.relname, c.oid, c.relfilenode, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('user_wallets', 'wallet_transactions', 'wallet_audit_logs')
    ORDER BY c.relname;
  `);
  console.log('=== 1. PG_CLASS PHYSICAL TABLES ===');
  console.table(tablesRes.rows);

  // 2. Columns, types, nullability, default
  const columnsRes = await client.query(`
    SELECT table_name, column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('user_wallets', 'wallet_transactions', 'wallet_audit_logs')
    ORDER BY table_name, ordinal_position;
  `);
  console.log('=== 2. INFORMATION_SCHEMA COLUMNS ===');
  console.table(columnsRes.rows);

  // 3. Constraints (PK, FK, Check, Unique)
  const constraintsRes = await client.query(`
    SELECT
      tc.table_name,
      tc.constraint_name,
      tc.constraint_type,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name,
      rc.check_clause
    FROM information_schema.table_constraints tc
    LEFT JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    LEFT JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    LEFT JOIN (
      SELECT conname, pg_get_constraintdef(c.oid) AS check_clause
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE n.nspname = 'public'
    ) rc ON rc.conname = tc.constraint_name
    WHERE tc.table_schema = 'public'
      AND tc.table_name IN ('user_wallets', 'wallet_transactions', 'wallet_audit_logs')
    ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name;
  `);
  console.log('=== 3. TABLE CONSTRAINTS ===');
  console.table(constraintsRes.rows);

  // 4. Indexes
  const indexRes = await client.query(`
    SELECT
      tablename,
      indexname,
      indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename IN ('user_wallets', 'wallet_transactions', 'wallet_audit_logs')
    ORDER BY tablename, indexname;
  `);
  console.log('=== 4. INDEXES ===');
  console.table(indexRes.rows);

  // 5. Row Level Security Policies
  const rlsRes = await client.query(`
    SELECT
      schemaname,
      tablename,
      policyname,
      permissive,
      roles,
      cmd,
      qual,
      with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('user_wallets', 'wallet_transactions', 'wallet_audit_logs')
    ORDER BY tablename, policyname;
  `);
  console.log('=== 5. RLS POLICIES ===');
  console.table(rlsRes.rows);

  // 6. _migrations verification
  const migRes = await client.query(`
    SELECT name, executed_at
    FROM public._migrations
    WHERE name LIKE '%0055%'
    ORDER BY executed_at DESC;
  `);
  console.log('=== 6. _MIGRATIONS LOG ENTRY ===');
  console.table(migRes.rows);

  await client.end();
}

verifyCatalog().catch(err => {
  console.error('Catalog verification failed:', err);
  process.exit(1);
});
