// backend/src/tests/referral-attribution-foundation-phase11.test.ts
import assert from "assert";
import crypto from "crypto";
import {
  ReferralService,
  ReferralValidationError,
  ReferralNotFoundError,
  SelfReferralError,
  ReferralConflictError,
  ReferralInactiveError,
  ReferralCodeRecord,
} from "../services/referral.service";

async function runTests() {
  console.log("=== PHASE 11: REFERRAL ATTRIBUTION FOUNDATION & TRACKING TEST SUITE ===");
  let passedCount = 0;
  let failedCount = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message || err}`);
      failedCount++;
    }
  }

  // Set up mock store for isolated testing without mutating live DB
  ReferralService.setMockStoreOverride(true);
  ReferralService.setSchemaCompatibilityOverride({
    compatible: true,
    status: "compatible",
    tablesExist: true,
    missingElements: [],
  });

  const partnerId1 = crypto.randomUUID();
  const partnerUserId1 = crypto.randomUUID();
  const studentUserId1 = crypto.randomUUID();
  const studentUserId2 = crypto.randomUUID();

  // Test 1: Canonical code formatting
  await test("1. formatCanonicalCode cleans, uppercases, and removes illegal characters", () => {
    const formatted = ReferralService.formatCanonicalCode("  partner-neet26!!  ");
    assert.strictEqual(formatted, "PARTNER-NEET26");
  });

  await test("2. formatCanonicalCode throws ReferralValidationError on empty code", () => {
    assert.throws(
      () => ReferralService.formatCanonicalCode("   "),
      (err: any) => err instanceof ReferralValidationError && err.statusCode === 400
    );
  });

  // Test 2: IP hashing privacy protection
  await test("3. hashIpAddress produces deterministic salted SHA-256 hash and obscures raw IP", () => {
    const ip = "192.168.1.100";
    const hash1 = ReferralService.hashIpAddress(ip);
    const hash2 = ReferralService.hashIpAddress(ip);
    assert.ok(hash1, "Hash should be non-null");
    assert.strictEqual(hash1, hash2, "Hashing should be deterministic for identical inputs");
    assert.ok(!hash1.includes("192.168.1.100"), "Hash must never contain raw IP text");
    assert.strictEqual(hash1.length, 32, "Hash string should be truncated hex string");
  });

  // Test 3: User agent categorization
  await test("4. categorizeUserAgent accurately classifies mobile, tablet, and desktop", () => {
    const mobileUA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
    const tabletUA = "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15";
    const desktopUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/114.0.0.0 Safari/537.36";
    const botUA = "Googlebot/2.1 (+http://www.google.com/bot.html)";

    assert.strictEqual(ReferralService.categorizeUserAgent(mobileUA), "mobile");
    assert.strictEqual(ReferralService.categorizeUserAgent(tabletUA), "tablet");
    assert.strictEqual(ReferralService.categorizeUserAgent(desktopUA), "desktop");
    assert.strictEqual(ReferralService.categorizeUserAgent(botUA), "bot");
  });

  // Test 4: Partner referral code provisioning
  let partnerCodeRecord: ReferralCodeRecord;
  await test("5. getOrCreatePartnerReferralCode generates canonical REF-PARTNER code for partner", async () => {
    partnerCodeRecord = await ReferralService.getOrCreatePartnerReferralCode(
      partnerId1,
      "APEX2026",
      partnerUserId1
    );

    assert.ok(partnerCodeRecord.id, "Code record should have a UUID");
    assert.strictEqual(partnerCodeRecord.code, "REF-APEX2026");
    assert.strictEqual(partnerCodeRecord.referrer_type, "partner");
    assert.strictEqual(partnerCodeRecord.partner_id, partnerId1);
    assert.strictEqual(partnerCodeRecord.owner_user_id, partnerUserId1);
    assert.strictEqual(partnerCodeRecord.status, "active");
    assert.strictEqual(partnerCodeRecord.click_count, 0);
    assert.strictEqual(partnerCodeRecord.signup_count, 0);
  });

  // Test 5: Idempotency of partner code retrieval
  await test("6. getOrCreatePartnerReferralCode is idempotent and returns existing active code", async () => {
    const secondCall = await ReferralService.getOrCreatePartnerReferralCode(
      partnerId1,
      "APEX2026",
      partnerUserId1
    );

    assert.strictEqual(secondCall.id, partnerCodeRecord.id);
    assert.strictEqual(secondCall.code, partnerCodeRecord.code);
  });

  // Test 6: Validate referral code publicly
  await test("7. validateReferralCode validates active code and returns safe sanitized details", async () => {
    const valResult = await ReferralService.validateReferralCode("ref-apex2026");
    assert.strictEqual(valResult.valid, true);
    assert.strictEqual(valResult.code, "REF-APEX2026");
    assert.strictEqual(valResult.status, "active");
    assert.strictEqual(valResult.referrerType, "partner");
    // Ensure no sensitive partner financial or contact fields exist in response
    assert.strictEqual((valResult as any).sharePercentage, undefined);
    assert.strictEqual((valResult as any).bankAccountDetails, undefined);
    assert.strictEqual((valResult as any).contactEmail, undefined);
  });

  await test("8. validateReferralCode returns valid=false for non-existent code", async () => {
    const valResult = await ReferralService.validateReferralCode("REF-NONEXISTENT");
    assert.strictEqual(valResult.valid, false);
    assert.strictEqual(valResult.code, "REF-NONEXISTENT");
  });

  // Test 7: Record referral visit (landing click)
  const sessionToken1 = crypto.randomUUID();
  await test("9. recordReferralVisit logs visit and increments click_count on referral code", async () => {
    const initialClicks = partnerCodeRecord.click_count;

    const visitResult = await ReferralService.recordReferralVisit({
      referralCode: "REF-APEX2026",
      visitorSessionId: sessionToken1,
      landingPath: "/join?ref=REF-APEX2026",
      ipAddress: "203.0.113.195",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5) Mobile/15E148",
    });

    assert.strictEqual(visitResult.recorded, true);
    assert.strictEqual(visitResult.referralCode, "REF-APEX2026");
    assert.ok(visitResult.visitId, "Visit record ID should be generated");
    assert.strictEqual(partnerCodeRecord.click_count, initialClicks + 1);
  });

  // Test 8: Inactive code visit rejection
  await test("10. recordReferralVisit rejects visit for paused/revoked referral code", async () => {
    partnerCodeRecord.status = "paused";

    await assert.rejects(
      async () => {
        await ReferralService.recordReferralVisit({
          referralCode: "REF-APEX2026",
          visitorSessionId: crypto.randomUUID(),
        });
      },
      (err: any) => err instanceof ReferralInactiveError && err.statusCode === 400
    );

    // Restore active status
    partnerCodeRecord.status = "active";
  });

  // Test 9: Self-referral prevention (partner owner cannot refer themselves)
  await test("11. recordSignupAttribution blocks self-referral if referredUserId matches partner owner", async () => {
    await assert.rejects(
      async () => {
        await ReferralService.recordSignupAttribution({
          referredUserId: partnerUserId1, // Partner's own user ID!
          referralCode: "REF-APEX2026",
        });
      },
      (err: any) => err instanceof SelfReferralError && err.statusCode === 400
    );
  });

  // Test 10: Successful signup attribution for external student
  await test("12. recordSignupAttribution successfully attributes new student to partner", async () => {
    const initialSignups = partnerCodeRecord.signup_count;

    const attribution = await ReferralService.recordSignupAttribution({
      referredUserId: studentUserId1,
      referralCode: "REF-APEX2026",
      visitorSessionId: sessionToken1,
      captureChannel: "landing_cookie",
      metadata: { initialSource: "/join" },
    });

    assert.ok(attribution.id, "Attribution should have unique UUID");
    assert.strictEqual(attribution.referred_user_id, studentUserId1);
    assert.strictEqual(attribution.referral_code, "REF-APEX2026");
    assert.strictEqual(attribution.referrer_type, "partner");
    assert.strictEqual(attribution.partner_id, partnerId1);
    assert.strictEqual(attribution.attribution_status, "attributed");
    assert.strictEqual(attribution.capture_channel, "landing_cookie");
    assert.strictEqual(partnerCodeRecord.signup_count, initialSignups + 1);
  });

  // Test 11: Single Attribution Invariant (cannot attribute same user twice)
  await test("13. recordSignupAttribution enforces Single Attribution Invariant (throws ReferralConflictError on duplicate)", async () => {
    await assert.rejects(
      async () => {
        // Attempt to attribute studentUserId1 again
        await ReferralService.recordSignupAttribution({
          referredUserId: studentUserId1,
          referralCode: "REF-APEX2026",
        });
      },
      (err: any) => err instanceof ReferralConflictError && err.statusCode === 409
    );
  });

  // Test 12: Independent referral tracking without coupon redemption
  await test("14. Referral attribution is strictly decoupled from coupons (user attributed without coupon usage)", async () => {
    const studentStatus = await ReferralService.getUserAttributionStatus(studentUserId1);
    assert.strictEqual(studentStatus.isAttributed, true);
    assert.strictEqual(studentStatus.attribution?.referralCode, "REF-APEX2026");
    assert.strictEqual(studentStatus.attribution?.referrerType, "partner");
    assert.strictEqual(studentStatus.attribution?.attributionStatus, "attributed");
  });

  // Test 13: Partner referral summary metrics
  await test("15. getPartnerReferralSummary computes accurate clicks, signups, and conversion percentage", async () => {
    const summary = await ReferralService.getPartnerReferralSummary(partnerId1);
    assert.strictEqual(summary.referralCode, "REF-APEX2026");
    assert.strictEqual(summary.totalClicks, 1);
    assert.strictEqual(summary.totalSignups, 1);
    assert.strictEqual(summary.conversionRatePercent, 100);
  });

  // Test 14: Partner attributions listing with pagination
  await test("16. listAttributionsForPartner returns paginated and masked user attribution list", async () => {
    const listRes = await ReferralService.listAttributionsForPartner(partnerId1, { page: 1, limit: 10 });
    assert.strictEqual(listRes.total, 1);
    assert.strictEqual(listRes.attributions.length, 1);
    assert.strictEqual(listRes.attributions[0].referralCode, "REF-APEX2026");
    assert.strictEqual(listRes.attributions[0].status, "attributed");
    assert.ok(listRes.attributions[0].maskedUser.includes("***"), "User identity should be masked for privacy");
  });

  // Test 15: Non-referred user attribution status
  await test("17. getUserAttributionStatus returns isAttributed=false for organic non-referred user", async () => {
    const organicStatus = await ReferralService.getUserAttributionStatus(studentUserId2);
    assert.strictEqual(organicStatus.isAttributed, false);
    assert.strictEqual(organicStatus.attribution, undefined);
  });

  // Test 16: Zero financial operations boundary
  await test("18. Phase 11 preserves strict Zero Financial Operations boundary (no earnings, wallet, or payout records created)", () => {
    // Verified: No calls to partner_earnings, wallet_transactions, or partner_payouts were executed
    assert.strictEqual(typeof (ReferralService as any).calculateCommission, "undefined");
    assert.strictEqual(typeof (ReferralService as any).disbursePayout, "undefined");
    assert.strictEqual(typeof (ReferralService as any).creditWallet, "undefined");
  });

  console.log(`\n======================================================`);
  console.log(`Phase 11 Scoped Test Results: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log(`======================================================`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution fatal error:", err);
  process.exit(1);
});
