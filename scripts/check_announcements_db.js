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
    console.log('--- ANNOUNCEMENT TABLES ---');
    const tables = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name LIKE '%announcement%'
      ORDER BY table_name;
    `);
    console.log(tables.rows.map(r => r.table_name));

    console.log('\n--- ANNOUNCEMENT COLUMNS ---');
    const cols = await client.query(`
      SELECT table_name, column_name, data_type 
      FROM information_schema.columns 
      WHERE table_schema = 'public' AND table_name LIKE '%announcement%' 
      ORDER BY table_name, ordinal_position;
    `);
    console.log(cols.rows);

  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}

run();
