/**
 * Test Environment Safety Guard & Production Database Protection.
 *
 * Enforces strict fail-closed validation before any database-mutating test starts.
 * Rejects execution if connected to production, live payment credentials, or ambiguous environments.
 */

import { config } from '../config/env';

export interface EnvironmentSafetyCheck {
  isSafeForTesting: boolean;
  environment: string;
  databaseHost: string;
  isStagingIsolated: boolean;
  reasons: string[];
}

export function validateTestEnvironment(options?: { requireStagingIsolation?: boolean }): EnvironmentSafetyCheck {
  const reasons: string[] = [];
  const nodeEnv = (process.env.NODE_ENV !== undefined ? process.env.NODE_ENV : (config.NODE_ENV || '')).toLowerCase();
  const rawDbUrl = (process.env.DATABASE_URL !== undefined ? process.env.DATABASE_URL : (config.DATABASE_URL || ''));
  const dbUrl = rawDbUrl.toLowerCase();
  const rzpKey = (process.env.RAZORPAY_KEY_ID !== undefined ? process.env.RAZORPAY_KEY_ID : (config.RAZORPAY_KEY_ID || '')).toLowerCase();

  let databaseHost = 'unknown';
  try {
    if (rawDbUrl) {
      const parsed = new URL(rawDbUrl);
      databaseHost = parsed.host;
    }
  } catch {}

  // 1. Missing or undefined database URL
  if (!rawDbUrl || rawDbUrl.trim() === '') {
    reasons.push("DATABASE_URL is missing, empty, or undefined. Environment is ambiguous.");
  }

  // 2. Never allow test mutations in production NODE_ENV
  if (nodeEnv === 'production') {
    reasons.push("NODE_ENV is set to 'production'. Tests cannot execute against production environments.");
  }

  // 3. Ambiguous environment check
  const allowedEnvs = ['development', 'test', 'staging'];
  if (nodeEnv && !allowedEnvs.includes(nodeEnv)) {
    reasons.push(`NODE_ENV '${nodeEnv}' is ambiguous or unrecognized. Only 'development', 'test', or 'staging' permitted.`);
  }

  // 4. Inspect database connection string for production markers
  const productionMarkers = [
    'production',
    'prod-',
    '-prod.',
    'prod.db',
    'live-db',
    'prod_prefix4mock',
    'prefix4mock_production',
  ];

  for (const marker of productionMarkers) {
    if (dbUrl.includes(marker)) {
      reasons.push(`DATABASE_URL contains production marker '${marker}'. Automated test mutations are prohibited.`);
    }
  }

  // 5. Inspect Razorpay Key for Live / Production credentials
  if (rzpKey.startsWith('rzp_live_')) {
    reasons.push("Live Razorpay production credentials (rzp_live_...) detected. Automated testing is strictly blocked.");
  }

  // 6. Staging isolation verification
  const requireIsolation = options?.requireStagingIsolation || process.env.REQUIRE_ISOLATED_STAGING_DB === 'true';
  const isSharedDevDb = databaseHost.includes('oeqhtwianluoghquplkl');
  const isStagingIsolated = !isSharedDevDb && (
    databaseHost.includes('staging') ||
    databaseHost.includes('test') ||
    databaseHost.includes('localhost') ||
    databaseHost.includes('127.0.0.1')
  );

  if (requireIsolation && !isStagingIsolated) {
    reasons.push(
      `Dedicated staging database isolation required, but current connection host '${databaseHost}' is the shared development database. Staging E2E execution blocked.`
    );
  }

  const isSafeForTesting = reasons.length === 0;

  return {
    isSafeForTesting,
    environment: nodeEnv || 'development',
    databaseHost,
    isStagingIsolated,
    reasons,
  };
}

export function assertSafeTestEnvironment(options?: { requireStagingIsolation?: boolean }): void {
  const check = validateTestEnvironment(options);
  if (!check.isSafeForTesting) {
    const errorMsg = [
      '======================================================================',
      'CRITICAL SECURITY BLOCKER: UNSAFE TEST DATABASE ENVIRONMENT DETECTED',
      '======================================================================',
      ...check.reasons.map((r) => ` - BLOCKED: ${r}`),
      'Automated test execution halted immediately to prevent database pollution.',
      '======================================================================',
    ].join('\n');
    throw new Error(errorMsg);
  }
}
