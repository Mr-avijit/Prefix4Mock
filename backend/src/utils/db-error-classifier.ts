// backend/src/utils/db-error-classifier.ts

export type DatabaseErrorCategory =
  | "pool_timeout"
  | "connection_failure"
  | "table_missing"
  | "operational_error";

export interface ClassifiedDbError {
  isDatabaseError: boolean;
  category: DatabaseErrorCategory;
  statusCode: number;
  errorCode: string;
  message: string;
}

export class DatabaseOutageError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code = "DATABASE_UNAVAILABLE", statusCode = 503) {
    super(message);
    this.name = "DatabaseOutageError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class WalletTableMissingError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message = "Wallet database table does not exist. Migration 0055 is required.") {
    super(message);
    this.name = "WalletTableMissingError";
    this.code = "WALLET_TABLE_NOT_FOUND";
    this.statusCode = 503;
  }
}

/**
 * Checks whether an unknown error is a transient database connectivity failure,
 * network outage, DNS failure, or connection pool exhaustion.
 */
export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DatabaseOutageError) return true;

  const anyErr = err as Record<string, any>;
  const code = (anyErr?.code || "").toString().toUpperCase();
  const name = anyErr?.name || "";
  const msg = (anyErr?.message || String(err)).toLowerCase();

  // 1. Prisma P2024 / Pool acquisition timeout
  if (
    code === "P2024" ||
    msg.includes("timed out fetching a new connection from the connection pool") ||
    msg.includes("timed out fetching a connection from the pool") ||
    msg.includes("pool timeout")
  ) {
    return true;
  }

  // 2. Prisma Connection / Server unreachable errors
  if (
    code === "P1000" ||
    code === "P1001" ||
    code === "P1002" ||
    code === "P1008" ||
    code === "P1017" ||
    name === "PrismaClientInitializationError" ||
    name === "PrismaClientRustPanicError"
  ) {
    return true;
  }

  // 3. Node.js / OS socket, DNS, and network errors
  if (
    code === "ENOTFOUND" ||
    code === "EADDRNOTAVAIL" ||
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "EHOSTUNREACH" ||
    msg.includes("getaddrinfo enotfound") ||
    msg.includes("eaddrnotavail") ||
    msg.includes("can't reach database server") ||
    msg.includes("closed the connection") ||
    msg.includes("terminated unexpectedly") ||
    msg.includes("connection terminated") ||
    msg.includes("connection refused") ||
    msg.includes("connection closed")
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether an error is due to a missing database table (Prisma P2021 or Postgres relation does not exist).
 */
export function isTableMissingError(err: unknown, tableName?: string): boolean {
  if (!err) return false;

  if (err instanceof WalletTableMissingError) {
    if (tableName) {
      return (
        tableName.toLowerCase().includes("wallet") ||
        err.message.toLowerCase().includes(tableName.toLowerCase())
      );
    }
    return true;
  }

  const anyErr = err as Record<string, any>;
  const code = (anyErr?.code || "").toString().toUpperCase();
  const msg = (anyErr?.message || String(err)).toLowerCase();

  const isMissing =
    code === "P2021" ||
    code === "42P01" || // Postgres undefined_table
    msg.includes("does not exist in the current database") ||
    (msg.includes("relation") && msg.includes("does not exist"));

  if (!isMissing) return false;
  if (tableName) {
    return msg.includes(tableName.toLowerCase());
  }
  return true;
}

/**
 * Classifies any database error into an actionable, typed classification
 * with machine-readable error codes and HTTP status codes.
 */
export function classifyDatabaseError(err: unknown): ClassifiedDbError {
  if (isTableMissingError(err)) {
    return {
      isDatabaseError: true,
      category: "table_missing",
      statusCode: 503,
      errorCode: "DATABASE_TABLE_MISSING",
      message: "Database table not found. A required schema migration has not been applied.",
    };
  }

  if (isDatabaseConnectionError(err)) {
    const anyErr = err as Record<string, any>;
    const code = (anyErr?.code || "").toString().toUpperCase();
    const msg = (anyErr?.message || String(err)).toLowerCase();

    if (code === "P2024" || msg.includes("pool")) {
      return {
        isDatabaseError: true,
        category: "pool_timeout",
        statusCode: 503,
        errorCode: "DB_POOL_TIMEOUT",
        message: "Database connection pool exhausted. Please retry momentarily.",
      };
    }

    return {
      isDatabaseError: true,
      category: "connection_failure",
      statusCode: 503,
      errorCode: "DATABASE_UNAVAILABLE",
      message: "Database connectivity failure or server unreachable.",
    };
  }

  return {
    isDatabaseError: false,
    category: "operational_error",
    statusCode: 500,
    errorCode: "INTERNAL_ERROR",
    message: err instanceof Error ? err.message : String(err),
  };
}

