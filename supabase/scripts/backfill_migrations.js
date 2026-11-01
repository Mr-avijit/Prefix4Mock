const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

function loadEnv() {
  const envPath = path.join(__dirname, '../../.env.local');
  if (!fs.existsSync(envPath)) return;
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

async function backfill() {
  loadEnv();
  const connectionString = process.env.DATABASE_URL;
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    const list = [
      '0006_auth_account_lifecycle.sql',
      '0007_registration_drafts.sql',
      '0008_auth_otp_audit.sql',
      '0009_auth_user_helpers.sql',
      '0010_atomic_rate_limits.sql',
      '0011_announcements_enterprise_schema.sql',
      '0012_live_mock_ecosystem.sql',
      '0013_help_and_support_ecosystem.sql',
      '0014_admin_profile_and_avatar_storage.sql',
      '0015_coupon_management_legacy_parity.sql',
      '0016_coupon_hardening.sql'
    ];
    for (const name of list) {
      await client.query('INSERT INTO public._migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
    }
    console.log('Successfully backfilled migration logs.');
  } catch (err) {
    console.error('Failed to backfill:', err);
  } finally {
    await client.end();
  }
}

backfill();
