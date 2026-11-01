// scripts/run_migrations.js
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

// Read DATABASE_URL from .env.local
const envPath = path.join(__dirname, '../.env.local');
let databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  const match = envContent.match(/DATABASE_URL=(.+)/);
  if (match) {
    databaseUrl = match[1].trim();
  }
}

if (!databaseUrl) {
  console.error('Error: DATABASE_URL not found in environment or .env.local');
  process.exit(1);
}

// Read migration file
const migrationPath = path.join(__dirname, '../supabase/migrations/0017_subscription_system_native_razorpay.sql');
if (!fs.existsSync(migrationPath)) {
  console.error(`Error: Migration file not found at ${migrationPath}`);
  process.exit(1);
}
const sql = fs.readFileSync(migrationPath, 'utf8');

async function run() {
  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false } // Required for Supabase external connections
  });

  try {
    console.log('Connecting to Supabase Database...');
    await client.connect();
    console.log('Connection successful. Running migration...');
    
    // Execute migration SQL
    await client.query(sql);
    
    console.log('Migration applied successfully!');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
