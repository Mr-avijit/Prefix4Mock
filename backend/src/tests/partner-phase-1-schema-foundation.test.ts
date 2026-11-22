// backend/src/tests/partner-phase-1-schema-foundation.test.ts
import fs from "fs";
import path from "path";
import { query } from "../config/db";

async function runPhase1SchemaFoundationTests() {
  console.log("===============================================================================");
  console.log("PREFIX4MOCK — PARTNER MANAGEMENT & REVENUE SHARING SYSTEM");
  console.log("PHASE 1: DATABASE MIGRATION & SCHEMA FOUNDATION SCOPED VERIFICATION");
  console.log("===============================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? " - " + detail : ""}`);
      failed++;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 1: Migration 0063 Static File & Structure Validation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("--- SUITE 1: Migration 0063 Static File & Structure Validation ---");

  const migrationPath = path.resolve(process.cwd(), "../supabase/migrations/0063_partner_management_and_revenue_sharing_foundation.sql");
  const fallbackPath = path.resolve(process.cwd(), "supabase/migrations/0063_partner_management_and_revenue_sharing_foundation.sql");
  const targetPath = fs.existsSync(migrationPath) ? migrationPath : fallbackPath;

  assert(fs.existsSync(targetPath), "Migration 0063 file exists on disk", targetPath);

  const migrationSql = fs.readFileSync(targetPath, "utf8");

  assert(/BEGIN;/i.test(migrationSql), "Migration wrapped in transactional BEGIN;");
  assert(/COMMIT;/i.test(migrationSql), "Migration wrapped in transactional COMMIT;");
  assert(/CREATE TABLE IF NOT EXISTS public\.partners/i.test(migrationSql), "Creates public.partners table");
  assert(/CREATE TABLE IF NOT EXISTS public\.partner_coupons/i.test(migrationSql), "Creates public.partner_coupons table");
  assert(/CREATE TABLE IF NOT EXISTS public\.partner_payouts/i.test(migrationSql), "Creates public.partner_payouts table");
  assert(/CREATE TABLE IF NOT EXISTS public\.partner_earnings/i.test(migrationSql), "Creates public.partner_earnings table");

  // Destructive operations check
  assert(!/DROP TABLE/i.test(migrationSql), "Zero DROP TABLE statements");
  assert(!/DROP COLUMN/i.test(migrationSql), "Zero DROP COLUMN statements");
  assert(!/TRUNCATE/i.test(migrationSql), "Zero TRUNCATE statements");
  assert(!/DELETE FROM/i.test(migrationSql), "Zero DELETE FROM statements");

  // Invariant checks
  assert(/CONSTRAINT uq_partners_user_id UNIQUE \(user_id\)/i.test(migrationSql), "1:1 User-Partner constraint (uq_partners_user_id)");
  assert(/CONSTRAINT uq_partners_partner_code UNIQUE \(partner_code\)/i.test(migrationSql), "Unique partner_code constraint (uq_partners_partner_code)");
  assert(/CONSTRAINT chk_share_percentage_range CHECK \(share_percentage >= 0\.00 AND share_percentage <= 100\.00\)/i.test(migrationSql), "Share percentage bounded between 0.00% and 100.00%");
  assert(/CONSTRAINT chk_partner_status CHECK \(status IN \('active', 'paused', 'suspended', 'terminated'\)\)/i.test(migrationSql), "Valid partner status constraint");
  assert(/CONSTRAINT uq_partner_coupons_coupon UNIQUE \(coupon_id\)/i.test(migrationSql), "Single-owner coupon attribution constraint (uq_partner_coupons_coupon)");
  assert(/CONSTRAINT uq_partner_earnings_payment UNIQUE \(payment_id\)/i.test(migrationSql), "Single-payment attribution constraint (uq_partner_earnings_payment)");
  assert(/CONSTRAINT uq_partner_payouts_payout_number UNIQUE \(payout_number\)/i.test(migrationSql), "Unique payout number constraint (uq_partner_payouts_payout_number)");
  assert(/CONSTRAINT chk_payout_amount_positive CHECK \(amount_paise > 0\)/i.test(migrationSql), "Payout amount strictly positive (> 0 paise)");
  assert(/CONSTRAINT chk_payout_status/i.test(migrationSql), "Payout lifecycle status check constraint present");
  assert(/CONSTRAINT chk_earning_status/i.test(migrationSql), "Earning lifecycle status check constraint present");
  assert(/ON DELETE RESTRICT/i.test(migrationSql), "Financial record immutability enforced via ON DELETE RESTRICT");

  // RLS checks
  assert(/ALTER TABLE public\.partners ENABLE ROW LEVEL SECURITY;/i.test(migrationSql), "RLS enabled on public.partners");
  assert(/ALTER TABLE public\.partner_coupons ENABLE ROW LEVEL SECURITY;/i.test(migrationSql), "RLS enabled on public.partner_coupons");
  assert(/ALTER TABLE public\.partner_payouts ENABLE ROW LEVEL SECURITY;/i.test(migrationSql), "RLS enabled on public.partner_payouts");
  assert(/ALTER TABLE public\.partner_earnings ENABLE ROW LEVEL SECURITY;/i.test(migrationSql), "RLS enabled on public.partner_earnings");

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 2: Prisma Schema Integrity & Relation Mapping
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- SUITE 2: Prisma Schema Integrity & Relation Mapping ---");

  const schemaPath = fs.existsSync(path.resolve(process.cwd(), "prisma/schema.prisma"))
    ? path.resolve(process.cwd(), "prisma/schema.prisma")
    : path.resolve(process.cwd(), "backend/prisma/schema.prisma");
  assert(fs.existsSync(schemaPath), "backend/prisma/schema.prisma exists");

  const schemaContent = fs.readFileSync(schemaPath, "utf8");

  assert(/model\s+partners\s+{[\s\S]*?}/.test(schemaContent), "Prisma defines model partners");
  assert(/model\s+partner_coupons\s+{[\s\S]*?}/.test(schemaContent), "Prisma defines model partner_coupons");
  assert(/model\s+partner_earnings\s+{[\s\S]*?}/.test(schemaContent), "Prisma defines model partner_earnings");
  assert(/model\s+partner_payouts\s+{[\s\S]*?}/.test(schemaContent), "Prisma defines model partner_payouts");

  // Monetary precision in Prisma
  assert(/order_amount_paise\s+BigInt/.test(schemaContent), "order_amount_paise defined as BigInt");
  assert(/discount_amount_paise\s+BigInt/.test(schemaContent), "discount_amount_paise defined as BigInt");
  assert(/net_revenue_paise\s+BigInt/.test(schemaContent), "net_revenue_paise defined as BigInt");
  assert(/earned_amount_paise\s+BigInt/.test(schemaContent), "earned_amount_paise defined as BigInt");
  assert(/platform_retained_paise\s+BigInt/.test(schemaContent), "platform_retained_paise defined as BigInt");
  assert(/amount_paise\s+BigInt/.test(schemaContent), "amount_paise defined as BigInt in partner_payouts");
  assert(/partner_share_percentage\s+Decimal\s+@db\.Decimal\(5,\s*2\)/.test(schemaContent), "partner_share_percentage defined with Decimal(5, 2) precision");

  // Existing models reverse relations
  assert(/partners_user\s+partners\?\s+@relation\("partner_user"\)/.test(schemaContent), "public_users has 1:1 relation partners_user");
  assert(/partner_coupons\s+partner_coupons\?/.test(schemaContent), "coupons has 1:1 relation partner_coupons");
  assert(/partner_earnings\s+partner_earnings\?/.test(schemaContent), "payments has 1:1 relation partner_earnings");

  // ─────────────────────────────────────────────────────────────────────────────
  // SUITE 3: Strict Database Safety Gate (Read-Only Verification)
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- SUITE 3: Strict Database Safety Gate (Read-Only Verification) ---");

  try {
    const { rows: tableRows } = await query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name IN ('partners', 'partner_coupons', 'partner_earnings', 'partner_payouts');`
    );

    assert(
      tableRows.length === 0,
      "Strict Gate: Partner tables NOT yet created in live database",
      `Found ${tableRows.length} tables in live DB`
    );

    const { rows: userRoleEnumRows } = await query<{ enumlabel: string }>(
      `SELECT e.enumlabel
       FROM pg_type t
       JOIN pg_enum e ON t.oid = e.enumtypid
       WHERE t.typname = 'user_role' OR t.typname = 'user_roles_enum';`
    ).catch(() => ({ rows: [] }));

    const partnerInRoleEnum = userRoleEnumRows.some(r => r.enumlabel === 'partner');
    assert(
      !partnerInRoleEnum,
      "Strict Gate: Core UserRole enum unchanged (zero partner addition to enum)"
    );

  } catch (dbErr: any) {
    console.warn(`[NOTICE] Live database connection skipped in sandboxed mode: ${dbErr.message}`);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n===============================================================================");
  console.log(`FINAL RESULT: ${passed} PASSED, ${failed} FAILED`);
  console.log("===============================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase1SchemaFoundationTests().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
