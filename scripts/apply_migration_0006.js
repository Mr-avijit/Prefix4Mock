/* eslint-disable */
const fs = require("fs");
const path = require("path");

async function run() {
  const sqlPath = path.join(__dirname, "../supabase/migrations/0006_auth_account_lifecycle.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");

  console.log("Migration 0006 SQL content:");
  console.log(sql);

  let pg;
  try {
    pg = require("pg");
  } catch (err) {
    console.log("pg package not found in node_modules, checking pg-native or alternative...");
  }

  if (pg) {
    const { Client } = pg;
    const client = new Client({
      connectionString: process.env.DATABASE_URL || "postgresql://postgres:Avijit@2166@db.oeqhtwianluoghquplkl.supabase.co:5432/postgres",
      ssl: { rejectUnauthorized: false }
    });

    try {
      await client.connect();
      console.log("Connected to PostgreSQL database!");
      await client.query(sql);
      console.log("Migration 0006 applied successfully!");
      await client.end();
    } catch (dbErr) {
      console.error("Database connection error:", dbErr.message);
    }
  } else {
    console.log("pg module is not installed locally. Migration file is ready in supabase/migrations/0006_auth_account_lifecycle.sql.");
  }
}

run().catch(console.error);
