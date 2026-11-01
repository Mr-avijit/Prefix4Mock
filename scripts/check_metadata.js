const { Client } = require('pg');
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

    const tables = ['languages', 'difficulties', 'boards', 'classes', 'exams', 'subjects', 'topics'];
    for (const table of tables) {
      console.log(`\n--- TABLE: ${table} ---`);
      try {
        const res = await client.query(`SELECT * FROM "${table}"`);
        console.log(res.rows);
      } catch (err) {
        console.error(`Error querying ${table}:`, err.message);
      }
    }

  } catch (err) {
    console.error('Database connection error:', err);
  } finally {
    await client.end();
  }
}

main();
