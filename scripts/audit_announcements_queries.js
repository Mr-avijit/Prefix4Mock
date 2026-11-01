const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envPath = path.join(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
  const envConfig = dotenv.parse(fs.readFileSync(envPath));
  for (const k in envConfig) process.env[k] = envConfig[k];
}

async function audit() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('=== DATABASE SCHEMA AUDIT ===');

    // Check announcement tables columns
    const tables = [
      'announcements',
      'announcement_targets',
      'announcement_attachments',
      'announcement_reads',
      'announcement_acknowledgements',
      'users',
      'user_profiles',
      'student_profiles',
      'aspirant_profiles',
      'expert_profiles',
      'classes',
      'exams'
    ];

    for (const table of tables) {
      const res = await client.query(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_name = $1 AND table_schema = 'public'`,
        [table]
      );
      console.log(`\nTable [${table}] (${res.rows.length} columns):`);
      console.log(res.rows.map(r => `${r.column_name}: ${r.data_type}`).join(', '));
    }

    console.log('\n=== RLS POLICIES AUDIT ===');
    const rlsRes = await client.query(`
      SELECT tablename, policyname, roles, cmd 
      FROM pg_policies 
      WHERE tablename LIKE '%announcement%';
    `);
    console.log(rlsRes.rows);

  } catch (err) {
    console.error('Audit failed:', err);
  } finally {
    await client.end();
  }
}

audit();
