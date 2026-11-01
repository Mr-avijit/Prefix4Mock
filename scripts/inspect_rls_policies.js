const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '../.env.local');
let envContent = '';
if (fs.existsSync(envPath)) {
  envContent = fs.readFileSync(envPath, 'utf8');
}

const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let value = match[2] ? match[2].trim() : '';
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.substring(1, value.length - 1);
    }
    env[match[1]] = value;
    process.env[match[1]] = value;
  }
});

const databaseUrl = env.DATABASE_URL || process.env.DATABASE_URL;

async function main() {
  if (!databaseUrl) {
    console.error('DATABASE_URL is missing.');
    process.exit(1);
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();

    // Query active RLS policies
    console.log(`\n================= ACTIVE RLS POLICIES =================`);
    const policyRes = await client.query(`
      SELECT schemaname, tablename, policyname, permissive, cmd, qual, with_check 
      FROM pg_policies 
      WHERE schemaname = 'public' AND tablename IN ('user_subscriptions', 'payments', 'subscription_audit_logs', 'subscription_plans', 'billing_addresses')
      ORDER BY tablename, policyname;
    `);
    policyRes.rows.forEach(r => {
      console.log(`Table: ${r.tablename} | Policy: ${r.policyname} | Cmd: ${r.cmd} | Qual: ${r.qual} | WithCheck: ${r.with_check}`);
    });

    // Query table constraints
    console.log(`\n================= TABLE CONSTRAINTS =================`);
    const constraintRes = await client.query(`
      SELECT conname, contype, pg_get_constraintdef(c.oid) as condef
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE n.nspname = 'public' AND (conname LIKE '%plan%' OR conname LIKE '%sub%' OR conname LIKE '%pay%' OR conname LIKE '%address%')
      ORDER BY conname;
    `);
    constraintRes.rows.forEach(r => {
      console.log(`Name: ${r.conname} | Type: ${r.contype} | Definition: ${r.condef}`);
    });

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

main();
