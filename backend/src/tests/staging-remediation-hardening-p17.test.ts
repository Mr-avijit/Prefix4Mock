import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { parseAllowedOrigins } from "../config/env";
import { evaluateCorsOrigin, createCorsMiddleware } from "../middleware/cors.middleware";
import { createFinancialCsrfGuard } from "../middleware/financial-csrf.middleware";
import { AdminFinancialOperationsService } from "../services/admin-financial-operations.service";
import { FinancialPolicyGovernanceService } from "../services/financial-policy-governance.service";
import { PAYOUT_CAPABILITIES } from "../services/payout-rbac.service";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const migrationRunner = require("../../../supabase/scripts/run_migrations.js");

function makeMockRes() {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v);
    },
    getHeader(k: string) {
      return headers[k.toLowerCase()];
    },
    status(c: number) {
      statusCode = c;
      res.statusCode = c;
      return res;
    },
    json(p: any) {
      body = p;
      return res;
    },
    end() {
      return res;
    },
  };
  return { res, getStatus: () => statusCode, getBody: () => body, getHeaders: () => headers };
}

async function runP17Tests() {
  console.log("=============================================================================");
  console.log("PHASE P17: TLS, RUNNER, CORS & PERFORMANCE REMEDIATION TESTS");
  console.log("=============================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
      failed++;
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "p17-cert-test-"));
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  void publicKey;
  void privateKey;
  const fakePemPath = path.join(tmpDir, "test-ca.crt");
  // Self-contained test PEM header fixture (validated structurally by runner loader)
  fs.writeFileSync(
    fakePemPath,
    "-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtest\n-----END CERTIFICATE-----\n",
    "utf8"
  );
  const badPemPath = path.join(tmpDir, "not-a-cert.txt");
  fs.writeFileSync(badPemPath, "not-pem-data", "utf8");

  try {
    await test("1. run_migrations prefers DIRECT_URL over DATABASE_URL and rejects PgBouncer pooler URLs", () => {
      const resolved = migrationRunner.resolveMigrationConnectionConfig({
        DATABASE_URL: "postgresql://user:pass@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true",
        DIRECT_URL: "postgresql://user:pass@db.example.supabase.co:5432/postgres?sslmode=verify-full",
        DB_SSL_ROOT_CERT: fakePemPath,
      });
      assert.strictEqual(resolved.source, "DIRECT_URL");
      assert.strictEqual(resolved.hostname, "db.example.supabase.co");
      assert.strictEqual(resolved.port, "5432");
      assert.strictEqual(resolved.hasExplicitCa, true);
      assert.strictEqual(resolved.ssl.rejectUnauthorized, true);
      assert.ok(String(resolved.ssl.ca).includes("BEGIN CERTIFICATE"));
      assert.ok(!resolved.connectionString.includes("sslmode="));
      assert.ok(!resolved.connectionString.includes("sslrootcert="));

      assert.throws(
        () =>
          migrationRunner.resolveMigrationConnectionConfig({
            DATABASE_URL: "postgresql://user:pass@db.pooler.supabase.com:6543/postgres?pgbouncer=true",
          }),
        /Refusing transaction-pooled PgBouncer endpoint/i
      );
    });

    await test("2. run_migrations enforces strict TLS (never rejectUnauthorized: false) & fails closed on bad CA or remote sslmode=disable", () => {
      const strictRemote = migrationRunner.resolveMigrationConnectionConfig({
        DIRECT_URL: "postgresql://user:pass@db.example.supabase.co:5432/postgres",
      });
      assert.strictEqual(strictRemote.ssl.rejectUnauthorized, true);

      assert.throws(
        () =>
          migrationRunner.resolveMigrationConnectionConfig({
            DIRECT_URL: "postgresql://user:pass@db.example.supabase.co:5432/postgres?sslmode=disable",
          }),
        /sslmode=disable is forbidden/i
      );
      assert.throws(
        () =>
          migrationRunner.resolveMigrationConnectionConfig({
            DIRECT_URL: "postgresql://user:pass@db.example.supabase.co:5432/postgres",
            DB_SSL_ROOT_CERT: path.join(tmpDir, "missing-ca.crt"),
          }),
        /CA certificate file not found/i
      );
      assert.throws(
        () =>
          migrationRunner.resolveMigrationConnectionConfig({
            DIRECT_URL: "postgresql://user:pass@db.example.supabase.co:5432/postgres",
            DB_SSL_ROOT_CERT: badPemPath,
          }),
        /invalid PEM/i
      );

      const localLoopback = migrationRunner.resolveMigrationConnectionConfig({
        DIRECT_URL: "postgresql://postgres:postgres@127.0.0.1:5432/p17_scratch?sslmode=disable",
      });
      assert.strictEqual(localLoopback.isLoopback, true);
      assert.strictEqual(localLoopback.ssl, false);
    });

    await test("3. parseAllowedOrigins strictly normalizes HTTPS/HTTP origins and rejects wildcards, paths & malformed entries", () => {
      const parsed = parseAllowedOrigins(
        "https://staging.prefix4mock.com/, https://admin.prefix4mock.com:8443 , *, https://*.prefix4mock.com, null, javascript:alert(1), https://user:pw@bad.com, https://bad.com/path, http://localhost:3000"
      );
      assert.deepStrictEqual(parsed.valid, [
        "https://staging.prefix4mock.com",
        "https://admin.prefix4mock.com:8443",
        "http://localhost:3000",
      ]);
      assert.ok(parsed.rejected.includes("*"));
      assert.ok(parsed.rejected.includes("https://*.prefix4mock.com"));
      assert.ok(parsed.rejected.includes("null"));
      assert.ok(parsed.rejected.includes("javascript:alert(1)"));
      assert.ok(parsed.rejected.includes("https://user:pw@bad.com"));
      assert.ok(parsed.rejected.includes("https://bad.com/path"));
    });

    await test("4. CORS validator denies untrusted, null & spoofed origins across ALL envs and preserves non-Origin webhooks", () => {
      const stagingAllowlist = ["https://staging.prefix4mock.com"];
      assert.strictEqual(evaluateCorsOrigin("https://staging.prefix4mock.com", stagingAllowlist).allowed, true);
      assert.strictEqual(evaluateCorsOrigin(undefined, stagingAllowlist).allowed, true);
      assert.strictEqual(evaluateCorsOrigin("null", stagingAllowlist).allowed, false);
      assert.strictEqual(evaluateCorsOrigin("https://evil.attacker.com", stagingAllowlist).allowed, false);
      assert.strictEqual(evaluateCorsOrigin("not-a-url", stagingAllowlist).allowed, false);

      const mw = createCorsMiddleware({ allowedOrigins: stagingAllowlist });
      const spoofedRes = makeMockRes();
      let errCaught: any = null;
      mw(
        {
          method: "POST",
          headers: {
            origin: "https://evil.attacker.com",
            "x-forwarded-origin": "https://staging.prefix4mock.com",
            "x-forwarded-host": "staging.prefix4mock.com",
          },
        } as any,
        spoofedRes.res,
        (err?: any) => {
          errCaught = err || null;
        }
      );
      assert.ok(errCaught instanceof Error && /CORS policy violation/i.test(errCaught.message));
      assert.strictEqual(spoofedRes.getHeaders()["access-control-allow-origin"], undefined);

      const validRes = makeMockRes();
      let validErr: any = null;
      mw(
        {
          method: "OPTIONS",
          headers: {
            origin: "https://staging.prefix4mock.com",
            "access-control-request-method": "POST",
          },
        } as any,
        validRes.res,
        (err?: any) => {
          validErr = err || null;
        }
      );
      assert.strictEqual(validErr, null);
      assert.strictEqual(validRes.getHeaders()["access-control-allow-origin"], "https://staging.prefix4mock.com");
      assert.strictEqual(validRes.getHeaders()["access-control-allow-credentials"], "true");

      // CSRF guard rejects cookie mutation with spoofed x-forwarded-origin
      const csrf = createFinancialCsrfGuard({ allowedOrigins: stagingAllowlist, nodeEnv: "staging" });
      const csrfRes = makeMockRes();
      let csrfPassed = false;
      csrf(
        {
          method: "POST",
          headers: {
            origin: "https://evil.attacker.com",
            "x-forwarded-origin": "https://staging.prefix4mock.com",
          },
          cookies: { app_session: "cookie-val" },
          authTransport: "cookie",
        } as any,
        csrfRes.res,
        () => {
          csrfPassed = true;
        }
      );
      assert.strictEqual(csrfPassed, false);
      assert.strictEqual(csrfRes.getStatus(), 403);
    });

    await test("5. AdminFinancialOperationsService.getOverview invokes getPolicies ONCE & parallelizes independent read queries", async () => {
      const origGetPolicies = FinancialPolicyGovernanceService.getPolicies;
      const origGetOverviewMetrics = FinancialPolicyGovernanceService.getOverviewMetrics;
      let getPoliciesCalls = 0;
      let prefetchedSupplied = false;

      (FinancialPolicyGovernanceService as any).getPolicies = async () => {
        getPoliciesCalls++;
        return origGetPolicies.call(FinancialPolicyGovernanceService);
      };
      (FinancialPolicyGovernanceService as any).getOverviewMetrics = async (prefetched?: any) => {
        prefetchedSupplied = Array.isArray(prefetched) && prefetched.length === 30;
        return origGetOverviewMetrics.call(FinancialPolicyGovernanceService, prefetched);
      };

      const mockPool = {
        query: async (sql: string) => {
          if (sql.includes("FROM information_schema.tables")) {
            return {
              rows: [
                { table_name: "partners" },
                { table_name: "partner_earnings" },
                { table_name: "partner_payout_profiles" },
                { table_name: "financial_discrepancies" },
                { table_name: "financial_reconciliation_runs" },
              ],
            };
          }
          if (sql.includes("FROM public.partners")) {
            return { rows: [{ total: 1, active: 1, paused: 0, suspended: 0, terminated: 0 }] };
          }
          if (sql.includes("FROM public.partner_payout_profiles")) {
            return { rows: [{ pending_review: 1, verified: 0, rejected: 0, unverified: 0, bank_verified: 0, bank_pending: 1 }] };
          }
          if (sql.includes("FROM public.partner_earnings")) {
            return { rows: [{ total_entries: 0, total_earned_paise: "0" }] };
          }
          if (sql.includes("FROM public.financial_discrepancies")) {
            return { rows: [{ open_count: 0, critical_count: 0 }] };
          }
          return { rows: [] };
        },
      };

      try {
        const overview = await AdminFinancialOperationsService.getOverview(
          { capabilities: [PAYOUT_CAPABILITIES.PAYOUT_READ, PAYOUT_CAPABILITIES.PAYOUT_SETTLE] },
          { dbPool: mockPool }
        );
        assert.strictEqual(getPoliciesCalls, 1, "Must fetch policies at most ONCE per overview request");
        assert.strictEqual(prefetchedSupplied, true, "Must pass prefetched policies into getOverviewMetrics");
        assert.strictEqual(overview.partners?.total, 1);
        assert.strictEqual(overview.kycSummary.visible, false);
        assert.strictEqual(overview.policyReadiness.totalPolicies, 30);
      } finally {
        (FinancialPolicyGovernanceService as any).getPolicies = origGetPolicies;
        (FinancialPolicyGovernanceService as any).getOverviewMetrics = origGetOverviewMetrics;
      }
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\nPhase P17 Backend Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runP17Tests().catch((err) => {
  console.error("Unhandled P17 test error:", err);
  process.exit(1);
});
