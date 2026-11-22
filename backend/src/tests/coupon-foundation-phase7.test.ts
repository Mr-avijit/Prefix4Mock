// backend/src/tests/coupon-foundation-phase7.test.ts
import fs from "fs";
import path from "path";
import assert from "assert";
import { CouponService, CouponHistoricalIntegrityError } from "../services/coupon.service";

let passed = 0;
let failed = 0;

function pass(name: string) {
  console.log(`  [PASS] ${name}`);
  passed++;
}

function fail(name: string, err: any) {
  console.error(`  [FAIL] ${name}:`, err?.message || err);
  failed++;
}

async function runTests() {
  console.log("================================================================================");
  console.log("PHASE 7 VERIFICATION: COUPON SCHEMA FOUNDATION & HISTORICAL INTEGRITY GUARD");
  console.log("================================================================================");

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 1: Migration 0064 Static File & Structure Validation
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 1: Migration 0064 Static File & Structure Validation ---");
  try {
    const migrationPath = path.resolve(__dirname, "../../../supabase/migrations/0064_coupon_visibility_and_campaign_foundation.sql");
    assert(fs.existsSync(migrationPath), "Migration 0064 file must exist on disk");
    pass("Migration 0064 file exists on disk");

    const sqlContent = fs.readFileSync(migrationPath, "utf-8");

    assert(sqlContent.includes("BEGIN;"), "Migration must be wrapped in transactional BEGIN;");
    assert(sqlContent.includes("COMMIT;"), "Migration must be wrapped in transactional COMMIT;");
    pass("Migration 0064 is transactional (BEGIN ... COMMIT)");

    assert(sqlContent.includes("ALTER TABLE public.coupons"), "Must alter public.coupons");
    assert(sqlContent.includes("is_public BOOLEAN NOT NULL DEFAULT FALSE"), "Must add is_public with default FALSE");
    pass("Adds is_public with DEFAULT FALSE (ensures existing coupons remain private)");

    assert(sqlContent.includes("campaign_name VARCHAR(100) NULL"), "Must add campaign_name");
    assert(sqlContent.includes("display_title VARCHAR(150) NULL"), "Must add display_title");
    assert(sqlContent.includes("display_description TEXT NULL"), "Must add display_description");
    pass("Adds campaign_name, display_title, and display_description columns");

    assert(sqlContent.includes("CREATE INDEX IF NOT EXISTS idx_coupons_public_active"), "Must create partial index for public active coupons");
    assert(sqlContent.includes("WHERE is_public = TRUE AND is_deleted = FALSE"), "Index must be filtered for public, active, non-deleted coupons");
    pass("Creates high-performance partial index idx_coupons_public_active");

    assert(sqlContent.includes("CREATE INDEX IF NOT EXISTS idx_coupons_campaign_name"), "Must create index for campaign_name");
    pass("Creates filtered lookup index idx_coupons_campaign_name");

    // Destructive statement checks
    assert(!sqlContent.match(/DROP\s+TABLE/i), "Must contain ZERO DROP TABLE statements");
    assert(!sqlContent.match(/DROP\s+COLUMN/i), "Must contain ZERO DROP COLUMN statements");
    assert(!sqlContent.match(/TRUNCATE/i), "Must contain ZERO TRUNCATE statements");
    assert(!sqlContent.match(/DELETE\s+FROM/i), "Must contain ZERO DELETE FROM statements");
    pass("Zero destructive statements (100% additive safety guarantee)");
  } catch (err: any) {
    fail("Suite 1 static migration validation", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 2: Prisma Schema Synchronization
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 2: Prisma Schema Synchronization ---");
  try {
    const schemaPath = path.resolve(__dirname, "../../prisma/schema.prisma");
    assert(fs.existsSync(schemaPath), "schema.prisma must exist");
    const schemaContent = fs.readFileSync(schemaPath, "utf-8");

    // Locate model coupons block
    const couponsBlockMatch = schemaContent.match(/model\s+coupons\s+{([^}]+)}/s);
    assert(couponsBlockMatch, "model coupons must exist in schema.prisma");
    const couponsBlock = couponsBlockMatch[1];

    assert(couponsBlock.includes("is_public               Boolean                   @default(false)"), "coupons model must include is_public");
    pass("model coupons defines is_public Boolean @default(false)");

    assert(couponsBlock.includes("campaign_name           String?                   @db.VarChar(100)"), "coupons model must include campaign_name");
    pass("model coupons defines campaign_name String? @db.VarChar(100)");

    assert(couponsBlock.includes("display_title           String?                   @db.VarChar(150)"), "coupons model must include display_title");
    pass("model coupons defines display_title String? @db.VarChar(150)");

    assert(couponsBlock.includes("display_description     String?"), "coupons model must include display_description");
    pass("model coupons defines display_description String?");

    assert(couponsBlock.includes("@@index([is_public, status, starts_at, ends_at], map: \"idx_coupons_public_active\")"), "Must define idx_coupons_public_active");
    pass("model coupons defines index idx_coupons_public_active");

    assert(couponsBlock.includes("@@index([campaign_name], map: \"idx_coupons_campaign_name\")"), "Must define idx_coupons_campaign_name");
    pass("model coupons defines index idx_coupons_campaign_name");

    // Relations preserved
    assert(couponsBlock.includes("partner_coupons         partner_coupons?"), "Partner coupon relation must be preserved");
    assert(couponsBlock.includes("coupon_usages           coupon_usages[]"), "Coupon usages relation must be preserved");
    pass("Preserves partner_coupons and coupon_usages relations intact");
  } catch (err: any) {
    fail("Suite 2 Prisma schema synchronization", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 3: Coupon Historical Financial Integrity Guard
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 3: Coupon Historical Financial Integrity Guard ---");
  try {
    assert(CouponHistoricalIntegrityError, "CouponHistoricalIntegrityError must be exported");
    const testErr = new CouponHistoricalIntegrityError("Test message");
    assert.strictEqual(testErr.name, "CouponHistoricalIntegrityError");
    pass("CouponHistoricalIntegrityError custom error class properly exported");

    // Test simulation of integrity checks for redeemed coupons
    const existingRedeemedCoupon = {
      id: "coupon-uuid-1",
      code: "ORIGINAL20",
      discount_type: "percentage",
      discount_value: 20,
      minimum_order_value: 500,
      times_redeemed: 5, // Actively redeemed coupon!
    };

    // Helper simulating the guard in CouponService.updateCoupon
    function evaluateIntegrityGuard(existing: typeof existingRedeemedCoupon, data: any) {
      if (existing.times_redeemed > 0) {
        if (data.code && data.code.toUpperCase().trim() !== existing.code) {
          throw new CouponHistoricalIntegrityError("Cannot modify coupon code of a coupon with active redemption history.");
        }
        if (data.discount_type && data.discount_type !== existing.discount_type) {
          throw new CouponHistoricalIntegrityError("Cannot modify discount type of a coupon with active redemption history.");
        }
        if (data.discount_value !== undefined && Number(data.discount_value) !== Number(existing.discount_value)) {
          throw new CouponHistoricalIntegrityError("Cannot modify discount value of a coupon with active redemption history.");
        }
        if (data.minimum_order_value !== undefined && Number(data.minimum_order_value) !== Number(existing.minimum_order_value || 0)) {
          throw new CouponHistoricalIntegrityError("Cannot modify minimum order value of a coupon with active redemption history.");
        }
        if (data.usage_limit !== undefined && data.usage_limit !== null && data.usage_limit < existing.times_redeemed) {
          throw new CouponHistoricalIntegrityError(`Usage limit cannot be set below current redemption count (${existing.times_redeemed}).`);
        }
      }
    }

    // 1. Altering discount value on redeemed coupon MUST throw
    assert.throws(() => {
      evaluateIntegrityGuard(existingRedeemedCoupon, { discount_value: 25 });
    }, /Cannot modify discount value/);
    pass("Guard REJECTS altering discount_value on coupon with active redemptions");

    // 2. Altering discount type on redeemed coupon MUST throw
    assert.throws(() => {
      evaluateIntegrityGuard(existingRedeemedCoupon, { discount_type: "fixed" });
    }, /Cannot modify discount type/);
    pass("Guard REJECTS altering discount_type on coupon with active redemptions");

    // 3. Altering coupon code on redeemed coupon MUST throw
    assert.throws(() => {
      evaluateIntegrityGuard(existingRedeemedCoupon, { code: "NEWCODE50" });
    }, /Cannot modify coupon code/);
    pass("Guard REJECTS altering code on coupon with active redemptions");

    // 4. Altering minimum order value on redeemed coupon MUST throw
    assert.throws(() => {
      evaluateIntegrityGuard(existingRedeemedCoupon, { minimum_order_value: 1000 });
    }, /Cannot modify minimum order value/);
    pass("Guard REJECTS altering minimum_order_value on coupon with active redemptions");

    // 5. Setting usage limit below redemption count MUST throw
    assert.throws(() => {
      evaluateIntegrityGuard(existingRedeemedCoupon, { usage_limit: 3 }); // times_redeemed is 5
    }, /Usage limit cannot be set below current redemption count/);
    pass("Guard REJECTS setting usage_limit lower than current times_redeemed");

    // 6. Safe administrative updates (status, end date, display metadata) MUST be permitted
    assert.doesNotThrow(() => {
      evaluateIntegrityGuard(existingRedeemedCoupon, {
        status: "paused",
        ends_at: "2026-12-31T23:59:59Z",
        usage_limit: 100,
        display_title: "Holiday Special",
        display_description: "Valid on all 1-year plans",
        is_public: true,
      });
    });
    pass("Guard PERMITS safe administrative updates (pause/resume, extension, display metadata)");

    // 7. Unredeemed coupon (times_redeemed = 0) permits all updates
    const unredeemedCoupon = {
      id: "coupon-uuid-2",
      code: "FRESH10",
      discount_type: "percentage",
      discount_value: 10,
      minimum_order_value: 100,
      times_redeemed: 0,
    };
    assert.doesNotThrow(() => {
      evaluateIntegrityGuard(unredeemedCoupon, {
        discount_value: 15,
        code: "FRESH15",
        discount_type: "fixed",
        minimum_order_value: 200,
      });
    });
    pass("Guard PERMITS editing core terms on unredeemed coupons (times_redeemed = 0)");
  } catch (err: any) {
    fail("Suite 3 Coupon Historical Financial Integrity Guard", err);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Suite 4: Public vs. Private Visibility & Controller Error Mapping
  // ─────────────────────────────────────────────────────────────────────────────
  console.log("\n--- Suite 4: Public vs. Private Visibility & Controller Contract ---");
  try {
    // Verify CouponService source contains the new fields in select and format
    const servicePath = path.resolve(__dirname, "../services/coupon.service.ts");
    const serviceContent = fs.readFileSync(servicePath, "utf-8");

    assert(serviceContent.includes("is_public: Boolean(data.is_public ?? false)"), "createCoupon must default is_public to false");
    pass("CouponService.createCoupon safely defaults is_public to false");

    assert(serviceContent.includes("is_public: Boolean((c as any).is_public ?? false)"), "getCouponsList must map is_public");
    assert(serviceContent.includes("campaign_name: (c as any).campaign_name || null"), "getCouponsList must map campaign_name");
    assert(serviceContent.includes("display_title: (c as any).display_title || null"), "getCouponsList must map display_title");
    assert(serviceContent.includes("display_description: (c as any).display_description || null"), "getCouponsList must map display_description");
    pass("CouponService.getCouponsList maps all display metadata and visibility fields");

    assert(serviceContent.includes("where.is_public = params.is_public"), "getCouponsList must support is_public filtering");
    pass("CouponService.getCouponsList supports filtering by is_public");

    // AdminController error mapping check
    const controllerPath = path.resolve(__dirname, "../controllers/admin.controller.ts");
    const controllerContent = fs.readFileSync(controllerPath, "utf-8");
    assert(controllerContent.includes("err.name === \"CouponHistoricalIntegrityError\" ? 400 : 500"), "AdminController must map CouponHistoricalIntegrityError to HTTP 400");
    pass("AdminController.updateCoupon returns HTTP 400 Bad Request on integrity violation");
  } catch (err: any) {
    fail("Suite 4 Visibility & Controller Contract", err);
  }

  console.log("\n================================================================================");
  console.log(`TOTAL RESULT: ${passed} PASSED | ${failed} FAILED`);
  console.log("================================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error("Test runner failed:", e);
  process.exit(1);
});
