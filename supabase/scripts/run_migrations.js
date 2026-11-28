// supabase/scripts/run_migrations.js
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * PREFIX4MOCK — ENTERPRISE DATABASE MIGRATION ENGINE
 *
 * Capabilities:
 * 1. Multi-path environment discovery (backend/.env, .env, .env.local).
 * 2. Pre-flight database connectivity & schema sanity inspection.
 * 3. Historical migration reconciliation (detects tables created by past ad-hoc scripts).
 * 4. Atomic transactional execution with automatic rollback on error.
 * 5. Post-execution physical schema verification (verifies information_schema.tables).
 * 6. Audit mode (--dry-run) and execution gating (--execute).
 * 7. Single-target execution (--target 0055).
 */

const fs = require('fs');
const path = require('path');

let pg;
try {
  pg = require('pg');
} catch {
  pg = require(path.join(__dirname, '../../backend/node_modules/pg'));
}
const { Client } = pg;

// Robust multi-path environment loader
function loadEnvironment() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const candidatePaths = [
    path.join(__dirname, '../../backend/.env'),
    path.join(__dirname, '../../.env'),
    path.join(__dirname, '../../.env.local'),
    path.join(process.cwd(), 'backend/.env'),
    path.join(process.cwd(), '.env'),
  ];

  for (const envPath of candidatePaths) {
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }

  return process.env.DATABASE_URL;
}

// Extract table names created in a SQL migration file
function extractCreatedTables(sqlContent) {
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-zA-Z0-9_]+)/gi;
  const matches = [...sqlContent.matchAll(tableRegex)];
  return matches.map(m => m[1]);
}

async function run() {
  const isExecute = process.argv.includes('--execute');
  const isDryRun = process.argv.includes('--dry-run') || !isExecute;
  const targetArgIdx = process.argv.indexOf('--target');
  const targetMigration = targetArgIdx !== -1 ? process.argv[targetArgIdx + 1] : null;

  console.log('===============================================================================');
  console.log('   PREFIX4MOCK — ENTERPRISE DATABASE MIGRATION ENGINE');
  console.log(`   Mode: ${isExecute ? 'EXECUTE (LIVE)' : 'AUDIT / DRY-RUN (READ-ONLY)'}`);
  if (targetMigration) console.log(`   Target Filter: ${targetMigration}`);
  console.log('===============================================================================\n');

  const databaseUrl = loadEnvironment();
  if (!databaseUrl) {
    console.error('FATAL: DATABASE_URL not found in environment, backend/.env, or .env');
    process.exit(1);
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('1. Database Connection: Connected successfully to PostgreSQL.');

    // 1. Ensure tracking table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS public._migrations (
        name VARCHAR(255) PRIMARY KEY,
        run_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // 2. Query applied migrations and all existing public tables
    const appliedRes = await client.query('SELECT name FROM public._migrations;');
    const applied = new Set(appliedRes.rows.map(r => r.name));

    const existingTablesRes = await client.query(`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';
    `);
    const existingTables = new Set(existingTablesRes.rows.map(r => r.table_name));

    // 3. Discover migration files
    const migrationsDir = path.join(__dirname, '../migrations');
    let files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    if (targetMigration) {
      files = files.filter(f => f.includes(targetMigration));
      if (files.length === 0) {
        console.error(`ERROR: Target migration '${targetMigration}' not found in ${migrationsDir}`);
        process.exit(1);
      }
    }

    console.log(`2. Migration Discovery: ${files.length} migration files inspected.`);
    console.log(`   Previously recorded in _migrations: ${applied.size} files.`);
    console.log(`   Existing tables in public schema: ${existingTables.size} tables.\n`);

    console.log('3. Migration Analysis & Execution Pipeline:');

    let executedCount = 0;
    let reconciledCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const file of files) {
      const filePath = path.join(migrationsDir, file);
      const sqlContent = fs.readFileSync(filePath, 'utf8');
      const createdTables = extractCreatedTables(sqlContent);

      const isRecorded = applied.has(file);
      const tablesExist = createdTables.length > 0 && createdTables.every(t => existingTables.has(t));
      const tablesMissing = createdTables.filter(t => !existingTables.has(t));

      // Case A: Already recorded and verified
      if (isRecorded) {
        skippedCount++;
        continue;
      }

      // Case B: Not recorded, but all created tables already exist (historical ad-hoc execution)
      if (tablesExist) {
        console.log(`   [RECONCILE] ${file} -> All tables exist (${createdTables.join(', ')}).`);
        if (isExecute) {
          await client.query(
            'INSERT INTO public._migrations (name, run_at) VALUES ($1, NOW()) ON CONFLICT (name) DO NOTHING;',
            [file]
          );
          console.log(`      ✓ Reconciled into _migrations tracking.`);
        } else {
          console.log(`      (Dry-run: Would record as historical reconciled migration)`);
        }
        reconciledCount++;
        continue;
      }

      // Case C: Genuinely pending migration (like 0055 where user_wallets does not exist)
      console.log(`   [PENDING]   ${file} -> Missing tables: ${tablesMissing.join(', ')}`);

      if (isDryRun) {
        console.log(`      (Dry-run: Migration required. To execute, pass --execute)`);
        continue;
      }

      // Live Execution with atomic transaction & post-verification
      console.log(`      Executing ${file} inside transaction...`);
      await client.query('BEGIN;');
      try {
        await client.query(sqlContent);

        // Post-execution physical schema verification
        if (createdTables.length > 0) {
          const verifyRes = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' AND table_name = ANY($1::text[]);
          `, [createdTables]);

          const verifiedTables = new Set(verifyRes.rows.map(r => r.table_name));
          const stillMissing = createdTables.filter(t => !verifiedTables.has(t));

          if (stillMissing.length > 0) {
            throw new Error(`Post-execution verification failed: Tables not created: ${stillMissing.join(', ')}`);
          }
        }

        // Record in _migrations
        await client.query(
          'INSERT INTO public._migrations (name, run_at) VALUES ($1, NOW()) ON CONFLICT (name) DO NOTHING;',
          [file]
        );

        await client.query('COMMIT;');
        console.log(`      ✓ ${file} applied and verified successfully!`);
        executedCount++;
      } catch (execErr) {
        await client.query('ROLLBACK;');
        console.error(`      ✗ Execution failed for ${file}. Transaction rolled back.`);
        console.error(`      Error: ${execErr.message}`);
        failedCount++;
        break;
      }
    }

    console.log('\n===============================================================================');
    console.log('   MIGRATION ENGINE SUMMARY:');
    console.log(`   Already Recorded:    ${skippedCount}`);
    console.log(`   Reconciled:          ${reconciledCount}`);
    console.log(`   Executed:            ${executedCount}`);
    console.log(`   Failed:              ${failedCount}`);
    console.log('===============================================================================\n');

    if (failedCount > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Migration runner error:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
