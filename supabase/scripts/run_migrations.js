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
  if (!process.env.DIRECT_URL || !process.env.DATABASE_URL) {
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
  }

  return process.env.DIRECT_URL || process.env.DATABASE_URL;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Resolves the authoritative direct session PostgreSQL connection configuration for migrations.
 * - Strictly prefers DIRECT_URL over DATABASE_URL.
 * - Rejects transaction-pooled PgBouncer endpoints (incompatible with CONCURRENTLY & session locks).
 * - Enforces strict TLS verification (rejectUnauthorized: true) and explicit CA certs when supplied.
 */
function resolveMigrationConnectionConfig(env = process.env) {
  const directUrl = (env.DIRECT_URL || '').trim();
  const databaseUrl = (env.DATABASE_URL || '').trim();
  const source = directUrl ? 'DIRECT_URL' : 'DATABASE_URL';
  const rawUrl = directUrl || databaseUrl;

  if (!rawUrl) {
    throw new Error('Missing DIRECT_URL or DATABASE_URL for migration execution.');
  }

  let normalizedRawUrl = rawUrl;
  if (normalizedRawUrl.includes('@') && normalizedRawUrl.split('@').length > 2) {
    const lastAt = normalizedRawUrl.lastIndexOf('@');
    const protoEnd = normalizedRawUrl.indexOf('://') + 3;
    const userInfo = normalizedRawUrl.slice(protoEnd, lastAt);
    const hostRest = normalizedRawUrl.slice(lastAt + 1);
    const colonIdx = userInfo.indexOf(':');
    if (colonIdx !== -1) {
      const user = userInfo.slice(0, colonIdx);
      const pwd = userInfo.slice(colonIdx + 1);
      if (!pwd.includes('%')) {
        normalizedRawUrl = `${normalizedRawUrl.slice(0, protoEnd)}${user}:${encodeURIComponent(pwd)}@${hostRest}`;
      }
    }
  }

  let parsed;
  try {
    parsed = new URL(normalizedRawUrl);
  } catch {
    throw new Error(`Invalid PostgreSQL connection URL in ${source}.`);
  }

  const hostname = (parsed.hostname || '').toLowerCase();
  const isLoopback = LOOPBACK_HOSTS.has(hostname);
  const pgbouncerFlag = (parsed.searchParams.get('pgbouncer') || '').toLowerCase() === 'true';
  if (pgbouncerFlag || parsed.port === '6543' || hostname.includes('.pooler.')) {
    throw new Error(
      `Refusing transaction-pooled PgBouncer endpoint (${hostname}:${parsed.port || '6543'}) for migrations. Configure direct session port 5432 in DIRECT_URL.`
    );
  }

  const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
  const explicitCaPath = (
    env.PGSSLROOTCERT ||
    env.DB_SSL_ROOT_CERT ||
    env.SUPABASE_DB_CA_CERT_PATH ||
    parsed.searchParams.get('sslrootcert') ||
    ''
  ).trim();

  if (!isLoopback && sslMode === 'disable') {
    throw new Error(`Insecure sslmode=disable is forbidden for remote migration host ${hostname}.`);
  }

  let ssl;
  if (isLoopback && (!sslMode || sslMode === 'disable')) {
    ssl = false;
  } else {
    let ca;
    if (explicitCaPath) {
      const resolvedCaPath = path.resolve(explicitCaPath);
      if (!fs.existsSync(resolvedCaPath)) {
        throw new Error(`Configured PostgreSQL CA certificate file not found: ${resolvedCaPath}`);
      }
      ca = fs.readFileSync(resolvedCaPath, 'utf8');
      if (!ca.includes('BEGIN CERTIFICATE')) {
        throw new Error(`Configured PostgreSQL CA certificate is invalid PEM: ${resolvedCaPath}`);
      }
    }
    ssl = {
      rejectUnauthorized: true,
      ...(ca ? { ca } : {}),
    };
  }

  // Remove sslmode/sslrootcert so pg-connection-string cannot silently alter explicit ssl config
  parsed.searchParams.delete('sslmode');
  parsed.searchParams.delete('sslrootcert');

  return {
    source,
    hostname,
    port: parsed.port || '5432',
    isLoopback,
    hasExplicitCa: Boolean(explicitCaPath),
    connectionString: parsed.toString(),
    ssl,
  };
}

// Extract table names created in a SQL migration file
function extractCreatedTables(sqlContent) {
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-zA-Z0-9_]+)/gi;
  const matches = [...sqlContent.matchAll(tableRegex)];
  return matches.map(m => m[1]);
}

const CONCURRENT_INDEX_DIRECTIVE = '-- @migration-mode: concurrent_index_split';
const CONCURRENTLY_DDL_REGEX = /\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY\b/i;

/**
 * Splits a PostgreSQL script into transactional vs non-transactional CREATE [UNIQUE] INDEX CONCURRENTLY
 * statements without breaking dollar-quoted `DO $$ ... $$` blocks.
 */
function splitSqlStatementsRespectingDollarQuotes(sqlContent) {
  const statements = [];
  let current = '';
  let inSingleQuote = false;
  let inLineComment = false;
  let dollarTag = null;

  for (let i = 0; i < sqlContent.length; i++) {
    const ch = sqlContent[i];
    const next = sqlContent[i + 1];

    if (inLineComment) {
      current += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (!inSingleQuote && !dollarTag && ch === '-' && next === '-') {
      inLineComment = true;
      current += ch;
      continue;
    }

    if (!dollarTag && ch === "'") {
      if (inSingleQuote && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      current += ch;
      continue;
    }

    if (!inSingleQuote && ch === '$') {
      const rest = sqlContent.slice(i);
      const tagMatch = rest.match(/^\$[A-Za-z0-9_]*\$/);
      if (tagMatch) {
        const tag = tagMatch[0];
        if (!dollarTag) {
          dollarTag = tag;
        } else if (dollarTag === tag) {
          dollarTag = null;
        }
        current += tag;
        i += tag.length - 1;
        continue;
      }
    }

    if (!inSingleQuote && !dollarTag && ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed + ';');
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail && tail.replace(/--[^\n]*/g, '').trim()) {
    statements.push(tail);
  }
  return statements;
}

/**
 * Builds an explicit, fail-closed execution plan separating transactional DDL from
 * opt-in `-- @migration-mode: concurrent_index_split` statements.
 */
function parseMigrationExecutionPlan(sqlContent, fileName = '<migration>') {
  const hasConcurrentStmt = CONCURRENTLY_DDL_REGEX.test(sqlContent);
  const hasDirective = sqlContent
    .split('\n')
    .slice(0, 10)
    .some((line) => line.trim() === CONCURRENT_INDEX_DIRECTIVE);

  if (hasConcurrentStmt && !hasDirective) {
    throw new Error(
      `Migration ${fileName} uses CONCURRENTLY without explicit '${CONCURRENT_INDEX_DIRECTIVE}' header; refusing silent transaction bypass.`
    );
  }

  if (!hasDirective) {
    return {
      mode: 'atomic_transaction',
      transactionalSql: sqlContent,
      concurrentIndexes: [],
    };
  }

  const statements = splitSqlStatementsRespectingDollarQuotes(sqlContent);
  const transactionalStatements = [];
  const concurrentIndexes = [];

  for (const stmt of statements) {
    const clean = stmt.replace(/^\s*(--[^\n]*\n)*/g, '').trim();
    if (!clean) continue;

    if (CONCURRENTLY_DDL_REGEX.test(clean)) {
      if (!/^CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY\s+/i.test(clean)) {
        throw new Error(
          `Unsupported CONCURRENTLY statement in ${fileName}; only top-level CREATE [UNIQUE] INDEX CONCURRENTLY is allowed outside transactions.`
        );
      }
      const nameMatch = clean.match(
        /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([A-Za-z0-9_]+)/i
      );
      concurrentIndexes.push({
        indexName: nameMatch ? nameMatch[1] : 'unknown_index',
        sql: clean,
      });
    } else {
      if (concurrentIndexes.length > 0) {
        throw new Error(
          `Migration ${fileName} places transactional DDL after CONCURRENTLY statements; keep all transactional DDL strictly before concurrent index creation.`
        );
      }
      transactionalStatements.push(stmt);
    }
  }

  return {
    mode: 'concurrent_index_split',
    transactionalSql: transactionalStatements.join('\n\n'),
    concurrentIndexes,
  };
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

  loadEnvironment();
  let connConfig;
  try {
    connConfig = resolveMigrationConnectionConfig(process.env);
  } catch (cfgErr) {
    console.error(`FATAL: ${cfgErr.message}`);
    process.exit(1);
  }

  console.log(`0. Connection Target: source=${connConfig.source}, host=${connConfig.hostname}:${connConfig.port}, tls=${connConfig.ssl ? 'strict-verify' : 'loopback-plain'}, explicitCa=${connConfig.hasExplicitCa}`);

  const client = new Client({
    connectionString: connConfig.connectionString,
    ssl: connConfig.ssl,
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

      const plan = parseMigrationExecutionPlan(sqlContent, file);

      // Live Execution with atomic transaction (and split concurrent index phase if explicitly declared)
      console.log(`      Executing ${file} [mode=${plan.mode}]...`);
      try {
        if (plan.transactionalSql && plan.transactionalSql.trim()) {
          await client.query('BEGIN;');
          try {
            await client.query(plan.transactionalSql);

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

            await client.query('COMMIT;');
          } catch (txErr) {
            await client.query('ROLLBACK;');
            throw txErr;
          }
        }

        for (const idxTask of plan.concurrentIndexes) {
          console.log(`      Building concurrent index ${idxTask.indexName} (outside transaction)...`);
          try {
            await client.query(idxTask.sql);
            const invalidCheck = await client.query(
              `SELECT i.indisvalid
               FROM pg_index i
               JOIN pg_class c ON c.oid = i.indexrelid
               JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = 'public' AND c.relname = $1`,
              [idxTask.indexName]
            );
            if (invalidCheck.rows.length > 0 && invalidCheck.rows[0].indisvalid === false) {
              throw new Error(
                `Concurrent index ${idxTask.indexName} exists in INVALID state. Recovery: DROP INDEX CONCURRENTLY IF EXISTS public.${idxTask.indexName};`
              );
            }
          } catch (idxErr) {
            console.error(
              `      ! Partial concurrent index failure on ${idxTask.indexName}. Manual recovery: DROP INDEX CONCURRENTLY IF EXISTS public.${idxTask.indexName};`
            );
            throw idxErr;
          }
        }

        // Record in _migrations ONLY after both transactional DDL and any concurrent indexes succeed cleanly
        await client.query(
          'INSERT INTO public._migrations (name, run_at) VALUES ($1, NOW()) ON CONFLICT (name) DO NOTHING;',
          [file]
        );
        console.log(`      ✓ ${file} applied and verified successfully!`);
        executedCount++;
      } catch (execErr) {
        console.error(`      ✗ Execution failed for ${file}.`);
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

if (require.main === module) {
  run();
}

module.exports = {
  loadEnvironment,
  resolveMigrationConnectionConfig,
  extractCreatedTables,
  parseMigrationExecutionPlan,
  splitSqlStatementsRespectingDollarQuotes,
  CONCURRENT_INDEX_DIRECTIVE,
};
