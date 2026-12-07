import fs from "fs";
import path from "path";
import { Pool, QueryResult, QueryResultRow } from "pg";
import { config } from "./env";
import { logger } from "../utils/logger";

let poolInstance: Pool | null = null;

/**
 * Returns the singleton direct PostgreSQL connection pool.
 * Connects directly to the PostgreSQL database hosted by Supabase via DATABASE_URL.
 * Does NOT use Supabase Auth, PostgREST, or any Supabase application layer.
 */
export function getDbPool(): Pool {
  if (poolInstance) return poolInstance;

  if (!config.DATABASE_URL) {
    throw new Error("[DatabaseConfig] DATABASE_URL is missing in environment configuration.");
  }

  let ssl: { rejectUnauthorized: boolean; ca?: string } | undefined;
  if (config.DB_SSL_ROOT_CERT) {
    const resolvedCa = path.resolve(config.DB_SSL_ROOT_CERT);
    if (!fs.existsSync(resolvedCa)) {
      throw new Error(`[DatabaseConfig] Configured DB_SSL_ROOT_CERT file not found: ${resolvedCa}`);
    }
    ssl = {
      rejectUnauthorized: true,
      ca: fs.readFileSync(resolvedCa, "utf8"),
    };
  }

  poolInstance = new Pool({
    connectionString: config.DATABASE_URL,
    max: config.DB_POOL_MAX,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ...(ssl ? { ssl } : {}),
  });

  poolInstance.on("error", (err) => {
    logger.error("[DatabasePool] Unexpected idle client error:", err);
  });

  return poolInstance;
}

/**
 * Executes a parameterized query using the direct PostgreSQL pool.
 */
export async function query<R extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<R>> {
  const pool = getDbPool();
  return pool.query<R>(text, params);
}

/**
 * Safely terminates all database pool clients during graceful shutdown.
 */
export async function closeDbPool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}

