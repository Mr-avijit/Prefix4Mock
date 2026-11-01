/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

// Simple parser for .env.local file
function loadEnv() {
  const envPath = path.join(__dirname, '../../.env.local');
  if (!fs.existsSync(envPath)) {
    console.error('.env.local file not found at:', envPath);
    return;
  }
  const content = fs.readFileSync(envPath, 'utf8');
  content.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const index = trimmed.indexOf('=');
    if (index === -1) return;
    const key = trimmed.slice(0, index).trim();
    let val = trimmed.slice(index + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  });
}

async function run() {
  loadEnv();
  
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('Error: DATABASE_URL not set in .env.local');
    process.exit(1);
  }
  
  console.log('Connecting to database...');
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected successfully!');
    
    // 1. Ensure the migrations tracking table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS public._migrations (
        name VARCHAR(255) PRIMARY KEY,
        run_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    
    // 2. Fetch already applied migrations
    const appliedRes = await client.query('SELECT name FROM public._migrations;');
    const applied = new Set(appliedRes.rows.map(r => r.name));
    
    // 3. If the migrations table was just created but we already have users table,
    // we should backfill the first 4 migrations so we don't try to run them again.
    const tablesCheck = await client.query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = 'users';
    `);
    
    if (tablesCheck.rows.length > 0 && applied.size === 0) {
      console.log('Detected existing schema but empty migrations table. Seeding historical migration logs...');
      const historical = [
        '0001_initial_schema.sql',
        '0002_indexes_and_constraints.sql',
        '0003_rls_policies.sql',
        '0004_seed_data.sql'
      ];
      for (const hist of historical) {
        await client.query('INSERT INTO public._migrations (name) VALUES ($1);', [hist]);
        applied.add(hist);
      }
    }
    
    // 4. Read migrations directory
    const migrationsDir = path.join(__dirname, '../migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();
      
    const pending = files.filter(f => !applied.has(f));
    console.log(`Found ${files.length} migration files. ${pending.length} are pending execution.`);
    
    for (const file of pending) {
      console.log(`\n-------------------------------------------`);
      console.log(`Running migration: ${file}`);
      console.log(`-------------------------------------------`);
      
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');
      
      await client.query('BEGIN');
      try {
        await client.query(sql);
        // Log migration run in tracking table
        await client.query('INSERT INTO public._migrations (name) VALUES ($1);', [file]);
        await client.query('COMMIT');
        console.log(`Migration ${file} completed successfully!`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`Error executing migration ${file}:`);
        console.error(err);
        throw err;
      }
    }
    
    console.log('\nAll migrations applied successfully!');
  } catch (err) {
    console.error('\nMigration run failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
