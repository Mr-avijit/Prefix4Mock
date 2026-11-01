/* eslint-disable @typescript-eslint/no-require-imports */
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

async function verify() {
  loadEnv();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL not set in env');
    process.exit(1);
  }
  
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  
  try {
    await client.connect();
    console.log('Connected to database for verification.\n');
    
    // 1. Check Tables and RLS status
    console.log('--- Table & RLS Policy Status Check ---');
    const rlsRes = await client.query(`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public'
      ORDER BY tablename;
    `);
    
    console.log(`Total public tables: ${rlsRes.rows.length}`);
    const withoutRls = rlsRes.rows.filter(r => !r.rowsecurity);
    if (withoutRls.length > 0) {
      console.warn(`WARNING: The following tables do not have RLS enabled:`, withoutRls.map(r => r.tablename));
    } else {
      console.log(`Success: All ${rlsRes.rows.length} tables have RLS ENABLED.`);
    }
    
    // 2. Check Triggers
    console.log('\n--- Trigger Check ---');
    const triggerRes = await client.query(`
      SELECT trigger_name, event_manipulation, event_object_table
      FROM information_schema.triggers
      WHERE trigger_schema = 'public' OR event_object_table = 'users';
    `);
    console.log(`Found public triggers:`);
    triggerRes.rows.forEach(t => {
      console.log(`- ${t.trigger_name} on table ${t.event_object_table} (${t.event_manipulation})`);
    });
    
    // Verify auth.users trigger
    const authTriggerRes = await client.query(`
      SELECT trigger_name, event_object_table 
      FROM information_schema.triggers 
      WHERE trigger_name = 'on_auth_user_created';
    `);
    if (authTriggerRes.rows.length > 0) {
      console.log(`Success: signup provisioning trigger 'on_auth_user_created' exists.`);
    } else {
      console.warn(`WARNING: signup provisioning trigger 'on_auth_user_created' is missing from auth.users schema.`);
    }
    
    // 3. Check Seed Data
    console.log('\n--- Seed Data Check ---');
    const roles = await client.query('SELECT code, name FROM public.roles ORDER BY code;');
    console.log('Seeded Roles:', roles.rows.map(r => `${r.code} (${r.name})`).join(', '));
    
    const difficulties = await client.query('SELECT code, weight FROM public.difficulties ORDER BY weight;');
    console.log('Seeded Difficulties:', difficulties.rows.map(d => `${d.code} (weight: ${d.weight})`).join(', '));
    
    const languages = await client.query('SELECT code, name FROM public.languages ORDER BY code;');
    console.log('Seeded Languages:', languages.rows.map(l => `${l.code} (${l.name})`).join(', '));
    
    console.log('\nVerification complete!');
  } catch (err) {
    console.error('Verification failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

verify();
