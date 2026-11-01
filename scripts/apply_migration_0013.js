const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envPath = path.join(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
  const envConfig = dotenv.parse(fs.readFileSync(envPath));
  for (const k in envConfig) process.env[k] = envConfig[k];
}

async function run() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Applying Migration 0013 (Help & Support Ecosystem)...');
    const sqlPath = path.join(__dirname, '../supabase/migrations/0013_help_and_support_ecosystem.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await client.query(sql);
    console.log('Migration 0013 Applied Successfully!');
  } catch (err) {
    console.error('Migration 0013 failed:', err);
  } finally {
    await client.end();
  }
}

run();
