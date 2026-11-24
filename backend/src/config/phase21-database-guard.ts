/**
 * PREFIX4MOCK — FINANCIAL POLICY GOVERNANCE INTEGRATION HARNESS
 * Phase 21: Database Safety Guard
 *
 * Mandatory fail-closed protection enforcing strict physical and logical isolation
 * before any database connection or migration command can execute.
 *
 * ABSOLUTE SAFETY INVARIANTS:
 * 1. Explicit Opt-In: PHASE21_DATABASE_TEST_ENABLED must be explicitly set to 'true'.
 * 2. Environment Mode: NODE_ENV must NOT be 'production' or 'staging'.
 * 3. Host Isolation: Target host MUST be strictly '127.0.0.1' or 'localhost'. Remote/cloud hosts are forbidden.
 * 4. Dedicated Database Name: Target database name MUST contain 'phase21_test' (e.g. 'prefix4mock_financial_governance_phase21_test').
 * 5. Shared DB Prohibition: Never reuse the main application DATABASE_URL or point to shared Supabase databases.
 */

export class DatabaseSafetyViolationError extends Error {
  public readonly code: string;
  public readonly details?: any;

  constructor(message: string, code: string = 'DATABASE_SAFETY_VIOLATION', details?: any) {
    super(message);
    this.name = 'DatabaseSafetyViolationError';
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, DatabaseSafetyViolationError.prototype);
  }
}

export interface DatabaseSafetyValidationResult {
  isSafe: boolean;
  host: string;
  port: number;
  databaseName: string;
  rejectionReason?: string;
  code?: string;
}

const FORBIDDEN_REMOTE_DOMAINS = [
  'supabase.co',
  'supabase.in',
  'pooler.supabase.com',
  'amazonaws.com',
  'rds.amazonaws.com',
  'azure.com',
  'google.com',
  'neon.tech',
  'cockroachlabs.cloud',
  'render.com',
  'railway.app',
  'fly.dev',
  'planetscale.com',
  'heroku.com',
];

const FORBIDDEN_DB_NAMES = [
  'postgres',
  'public',
  'template1',
  'template0',
  'prod',
  'production',
  'staging',
  'stage',
  'main',
  'master',
  'prefix4mock',
  'prefix4mock_dev',
  'prefix4mock_prod',
  'prefix4mock_staging',
];

/**
 * Parses and extracts connection components safely from a PostgreSQL connection string.
 */
export function parseDatabaseUrl(url: string): {
  protocol: string;
  username: string;
  host: string;
  port: number;
  database: string;
} {
  try {
    const parsed = new URL(url);
    const protocol = parsed.protocol.replace(':', '');
    const username = decodeURIComponent(parsed.username || '');
    const host = parsed.hostname || '';
    const port = parsed.port ? parseInt(parsed.port, 10) : 5432;
    const database = parsed.pathname.replace(/^\//, '').split('?')[0];

    return { protocol, username, host, port, database };
  } catch (err: any) {
    throw new DatabaseSafetyViolationError(
      `Invalid PostgreSQL connection URL format: ${err.message}`,
      'INVALID_DATABASE_URL'
    );
  }
}

/**
 * Validates whether a database connection string points to an explicitly isolated, disposable test database.
 */
export function validatePhase21DatabaseSafety(
  databaseUrl?: string,
  envOverride?: Record<string, string | undefined>
): DatabaseSafetyValidationResult {
  const env = envOverride || process.env;

  // 1. Explicit Opt-In Guard
  if (env.PHASE21_DATABASE_TEST_ENABLED !== 'true') {
    return {
      isSafe: false,
      host: '',
      port: 0,
      databaseName: '',
      rejectionReason:
        'Phase 21 database execution is disabled. PHASE21_DATABASE_TEST_ENABLED must be explicitly set to "true".',
      code: 'OPT_IN_NOT_ENABLED',
    };
  }

  // 2. Production & Staging Environment Mode Guard
  const nodeEnv = (env.NODE_ENV || '').toLowerCase();
  if (nodeEnv === 'production' || nodeEnv === 'staging') {
    return {
      isSafe: false,
      host: '',
      port: 0,
      databaseName: '',
      rejectionReason: `Phase 21 database operations are strictly prohibited in '${nodeEnv}' mode. Must fail closed.`,
      code: 'PRODUCTION_OR_STAGING_ENVIRONMENT',
    };
  }

  // 3. Database URL Presence Guard
  if (!databaseUrl || typeof databaseUrl !== 'string' || !databaseUrl.trim()) {
    return {
      isSafe: false,
      host: '',
      port: 0,
      databaseName: '',
      rejectionReason: 'Database connection URL is missing or empty.',
      code: 'MISSING_DATABASE_URL',
    };
  }

  // 4. URL Parsing & Protocol Verification
  let parsed: ReturnType<typeof parseDatabaseUrl>;
  try {
    parsed = parseDatabaseUrl(databaseUrl.trim());
  } catch (err: any) {
    return {
      isSafe: false,
      host: '',
      port: 0,
      databaseName: '',
      rejectionReason: `Malformed database URL: ${err.message}`,
      code: 'MALFORMED_URL',
    };
  }

  if (parsed.protocol !== 'postgresql' && parsed.protocol !== 'postgres') {
    return {
      isSafe: false,
      host: parsed.host,
      port: parsed.port,
      databaseName: parsed.database,
      rejectionReason: `Unsupported database protocol '${parsed.protocol}'. Only 'postgresql' or 'postgres' allowed.`,
      code: 'INVALID_PROTOCOL',
    };
  }

  // 5. Host Isolation Guard: strictly localhost / 127.0.0.1
  const hostLower = parsed.host.toLowerCase();
  const isLocalHost = hostLower === 'localhost' || hostLower === '127.0.0.1';

  if (!isLocalHost) {
    return {
      isSafe: false,
      host: parsed.host,
      port: parsed.port,
      databaseName: parsed.database,
      rejectionReason: `Non-local database host '${parsed.host}' rejected. Only local '127.0.0.1' or 'localhost' permitted for disposable test harness.`,
      code: 'REMOTE_HOST_REJECTED',
    };
  }

  // 6. Explicit Remote Domain Blacklist
  for (const domain of FORBIDDEN_REMOTE_DOMAINS) {
    if (hostLower.includes(domain)) {
      return {
        isSafe: false,
        host: parsed.host,
        port: parsed.port,
        databaseName: parsed.database,
        rejectionReason: `Host matches forbidden remote cloud provider pattern '${domain}'. Execution strictly blocked.`,
        code: 'FORBIDDEN_CLOUD_HOST',
      };
    }
  }

  // 7. Database Name Validation Guard
  const dbNameLower = parsed.database.toLowerCase();
  if (!dbNameLower) {
    return {
      isSafe: false,
      host: parsed.host,
      port: parsed.port,
      databaseName: '',
      rejectionReason: 'Database name is missing in connection string.',
      code: 'MISSING_DB_NAME',
    };
  }

  if (FORBIDDEN_DB_NAMES.includes(dbNameLower)) {
    return {
      isSafe: false,
      host: parsed.host,
      port: parsed.port,
      databaseName: parsed.database,
      rejectionReason: `Database name '${parsed.database}' is a protected system or primary database name. Rejected.`,
      code: 'PROTECTED_DB_NAME_REJECTED',
    };
  }

  const hasTestIdentifier = dbNameLower.includes('phase21_test') || dbNameLower.includes('financial_governance_phase21_test');
  if (!hasTestIdentifier) {
    return {
      isSafe: false,
      host: parsed.host,
      port: parsed.port,
      databaseName: parsed.database,
      rejectionReason: `Database name '${parsed.database}' lacks the mandatory 'phase21_test' identifier. Must be a dedicated disposable test database.`,
      code: 'TEST_IDENTIFIER_MISSING',
    };
  }

  // 8. Main Application DATABASE_URL Cross-Contamination Check
  const mainAppUrl = env.DATABASE_URL;
  if (mainAppUrl && typeof mainAppUrl === 'string' && mainAppUrl.trim()) {
    try {
      const parsedMain = parseDatabaseUrl(mainAppUrl.trim());
      if (
        parsedMain.host.toLowerCase() === parsed.host.toLowerCase() &&
        parsedMain.port === parsed.port &&
        parsedMain.database.toLowerCase() === parsed.database.toLowerCase()
      ) {
        // If main application DATABASE_URL is pointing to the exact same target, confirm it's not a shared production URL
        if (!parsedMain.database.toLowerCase().includes('phase21_test')) {
          return {
            isSafe: false,
            host: parsed.host,
            port: parsed.port,
            databaseName: parsed.database,
            rejectionReason: 'Target database collides with active main application DATABASE_URL. Execution rejected.',
            code: 'MAIN_DATABASE_COLLISION',
          };
        }
      }
    } catch {
      // Ignored if main app URL is unparseable
    }
  }

  return {
    isSafe: true,
    host: parsed.host,
    port: parsed.port,
    databaseName: parsed.database,
  };
}

/**
 * Asserts database safety. Throws DatabaseSafetyViolationError if unsafe.
 */
export function assertPhase21DatabaseSafety(
  databaseUrl?: string,
  envOverride?: Record<string, string | undefined>
): void {
  const result = validatePhase21DatabaseSafety(databaseUrl, envOverride);
  if (!result.isSafe) {
    throw new DatabaseSafetyViolationError(
      `[DATABASE SAFETY GUARD] Operation blocked: ${result.rejectionReason}`,
      result.code || 'DATABASE_SAFETY_VIOLATION',
      result
    );
  }
}

/**
 * Returns true if the database URL points to a disposable local test database.
 */
export function isDisposableTestDatabase(
  databaseUrl?: string,
  envOverride?: Record<string, string | undefined>
): boolean {
  return validatePhase21DatabaseSafety(databaseUrl, envOverride).isSafe;
}

/**
 * Returns true if the database URL targets a remote, cloud, or shared host.
 */
export function isSharedOrRemoteDatabase(databaseUrl?: string): boolean {
  if (!databaseUrl || typeof databaseUrl !== 'string') return true;
  try {
    const parsed = parseDatabaseUrl(databaseUrl.trim());
    const hostLower = parsed.host.toLowerCase();
    if (hostLower !== 'localhost' && hostLower !== '127.0.0.1') {
      return true;
    }
    for (const domain of FORBIDDEN_REMOTE_DOMAINS) {
      if (hostLower.includes(domain)) return true;
    }
    return false;
  } catch {
    return true; // malformed treated as unsafe
  }
}
