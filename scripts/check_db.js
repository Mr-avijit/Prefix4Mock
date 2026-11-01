const { Client } = require('pg');

// Read DATABASE_URL from .env.local
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envPath = path.join(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
  const envConfig = dotenv.parse(fs.readFileSync(envPath));
  for (const k in envConfig) {
    process.env[k] = envConfig[k];
  }
}

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to PostgreSQL database!');

    // Query tables list
    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);

    console.log('\n--- PUBLIC TABLES ---');
    tablesRes.rows.forEach(r => console.log(`- ${r.table_name}`));

    // Check counts of key tables
    const tablesToCheck = ['questions', 'question_options', 'question_media', 'question_subjects', 'question_topics', 'question_exams', 'boards', 'classes', 'exams', 'subjects', 'topics'];
    console.log('\n--- ROW COUNTS ---');
    for (const table of tablesToCheck) {
      try {
        const countRes = await client.query(`SELECT COUNT(*) FROM "${table}"`);
        console.log(`- ${table}: ${countRes.rows[0].count} rows`);
      } catch (err) {
        console.log(`- ${table}: TABLE DOES NOT EXIST OR QUERY FAILED (${err.message})`);
      }
    }

  } catch (err) {
    console.error('Database connection error:', err);
  } finally {
    await client.end();
  }
}

main();
