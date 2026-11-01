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
    
    const tables = ['user_subscriptions', 'payments', 'subscription_plans', 'billing_addresses', 'subscription_audit_logs'];
    for (const table of tables) {
      console.log(`\n================= TABLE: ${table} =================`);
      const res = await client.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = '${table}' 
        ORDER BY ordinal_position;
      `);
      console.table(res.rows);
    }

    // Check RLS status of these tables
    console.log(`\n================= RLS STATUS =================`);
    const rlsRes = await client.query(`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' AND tablename IN ('user_subscriptions', 'payments', 'subscription_plans', 'billing_addresses', 'subscription_audit_logs');
    `);
    console.table(rlsRes.rows);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

main();
