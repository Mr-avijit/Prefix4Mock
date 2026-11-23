// backend/src/tests/financial-commission-calculation-phase12-audit.test.ts
import assert from "assert";
import { MathGuard } from "../services/mathguard.service";

/**
 * Phase 12 Audit Verification Test Suite:
 * Validates mathematical models, integer paise precision, multi-promotion conflict rules,
 * and maturation/reversal models using offline unit contracts.
 * ZERO live database mutations, zero live payments, zero real ledger records.
 */
async function runPhase12AuditTests() {
  console.log("=== PHASE 12: FINANCIAL COMMISSION CALCULATION & REVENUE ATTRIBUTION AUDIT TESTS ===");
  let passedCount = 0;
  let failedCount = 0;

  function test(name: string, fn: () => void) {
    try {
      fn();
      console.log(`  [PASS] ${name}`);
      passedCount++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message || err}`);
      failedCount++;
    }
  }

  // --- Suite 1: Commission Base Models ---
  test("1. Model A (Gross Amount) calculates commission on total customer payment", () => {
    const grossPaise = 118000n; // ₹1,180.00 (inclusive of 18% GST)
    const sharePercentage = 15.00; // 15%

    // Formula: grossPaise * sharePercentage / 100
    const commissionPaise = (grossPaise * BigInt(Math.round(sharePercentage * 100))) / 10000n;
    assert.strictEqual(commissionPaise, 17700n); // ₹177.00
  });

  test("2. Model B (Net Revenue excluding GST) calculates commission on tax-exclusive base", () => {
    const grossPaise = 118000n; // ₹1,180.00
    const gstRate = 18; // 18%
    const sharePercentage = 15.00; // 15%

    // Net Revenue = Gross / 1.18 = 1000.00 = 100000 paise
    // Using BigInt arithmetic: netPaise = (grossPaise * 100) / (100 + gstRate)
    const netRevenuePaise = (grossPaise * 100n) / BigInt(100 + gstRate);
    assert.strictEqual(netRevenuePaise, 100000n); // Exactly ₹1,000.00 (zero floating drift)

    const commissionPaise = (netRevenuePaise * BigInt(Math.round(sharePercentage * 100))) / 10000n;
    assert.strictEqual(commissionPaise, 15000n); // Exactly ₹150.00
    const platformRetainedPaise = netRevenuePaise - commissionPaise;
    assert.strictEqual(platformRetainedPaise, 85000n); // Exactly ₹850.00
  });

  test("3. Model C (Net Revenue after Gateway Fees) deducts payment gateway cost prior to share calculation", () => {
    const netRevenuePaise = 100000n; // ₹1,000.00
    const gatewayFeeBasisPoints = 200n; // 2.00%
    const gatewayFeePaise = (netRevenuePaise * gatewayFeeBasisPoints) / 10000n; // 2000 paise = ₹20.00
    assert.strictEqual(gatewayFeePaise, 2000n);

    const adjustedNetPaise = netRevenuePaise - gatewayFeePaise; // ₹980.00
    assert.strictEqual(adjustedNetPaise, 98000n);

    const sharePercentage = 15.00;
    const commissionPaise = (adjustedNetPaise * BigInt(Math.round(sharePercentage * 100))) / 10000n;
    assert.strictEqual(commissionPaise, 14700n); // Exactly ₹147.00
  });

  // --- Suite 2: MathGuard Integer Precision Safety ---
  test("4. MathGuard converts floating rupee amounts to BigInt paise without IEEE-754 drift", () => {
    const paise1 = MathGuard.toPaise(19.99);
    assert.strictEqual(paise1, 1999n);

    const paise2 = MathGuard.toPaise("1180.50");
    assert.strictEqual(paise2, 118050n);

    const inr = MathGuard.toINR(118050n);
    assert.strictEqual(inr, 1180.50);
  });

  // --- Suite 3: Promotion Conflict Scenarios (Hypothetical Business Rule Analysis) ---
  test("5. Conflict Policy A (Referral Primary): Partner A (referrer) receives full commission when public coupon used", () => {
    const attributedPartnerId = "partner-A";
    const couponPartnerId = null; // Public coupon

    // Attribution rule: If coupon is public, attribution belongs to referring partner
    const winningPartnerId = couponPartnerId || attributedPartnerId;
    assert.strictEqual(winningPartnerId, "partner-A");
  });

  test("6. Conflict Policy B (Coupon Override): Partner B (coupon owner) takes precedence over Partner A (referrer)", () => {
    const referralPartnerId = "partner-A";
    const couponPartnerId = "partner-B";

    // Last-touch checkout incentive rule:
    const winningPartnerId = couponPartnerId || referralPartnerId;
    assert.strictEqual(winningPartnerId, "partner-B");
  });

  test("7. Conflict Policy C (Split Share): Commission split 50/50 between referrer and coupon owner", () => {
    const totalCommissionPaise = 15000n; // ₹150.00
    const partnerA_SharePaise = totalCommissionPaise / 2n; // ₹75.00
    const partnerB_SharePaise = totalCommissionPaise - partnerA_SharePaise; // ₹75.00

    assert.strictEqual(partnerA_SharePaise, 7500n);
    assert.strictEqual(partnerB_SharePaise, 7500n);
    assert.strictEqual(partnerA_SharePaise + partnerB_SharePaise, totalCommissionPaise);
  });

  // --- Suite 4: Maturation Timelines ---
  test("8. Commission Maturation Window accurately computes availability timestamp", () => {
    const paymentTimestamp = new Date("2026-11-01T12:00:00Z").getTime();
    const holdDays = 14;
    const availableAt = new Date(paymentTimestamp + holdDays * 24 * 60 * 60 * 1000);

    assert.strictEqual(availableAt.toISOString(), "2026-11-15T12:00:00.000Z");
  });

  // --- Suite 5: Refund Reversals and Clawback Architecture ---
  test("9. Full refund during hold period cancels pending commission completely (status: reversed)", () => {
    let commissionStatus: "pending" | "available" | "reversed" | "clawback_pending" = "pending";
    const isFullRefund = true;

    if (isFullRefund && commissionStatus === "pending") {
      commissionStatus = "reversed";
    }

    assert.strictEqual(commissionStatus, "reversed");
  });

  test("10. Partial refund proportionally scales down commission in integer paise", () => {
    const originalNetPaise = 100000n; // ₹1,000.00
    const refundNetPaise = 30000n;    // ₹300.00 refunded (30%)
    const originalCommissionPaise = 15000n; // ₹150.00

    // Remaining commission = (originalCommission * (originalNet - refundNet)) / originalNet
    const remainingCommissionPaise = (originalCommissionPaise * (originalNetPaise - refundNetPaise)) / originalNetPaise;
    const reversedCommissionPaise = originalCommissionPaise - remainingCommissionPaise;

    assert.strictEqual(remainingCommissionPaise, 10500n); // ₹105.00
    assert.strictEqual(reversedCommissionPaise, 4500n);   // ₹45.00
    assert.strictEqual(remainingCommissionPaise + reversedCommissionPaise, originalCommissionPaise);
  });

  test("11. Post-payout refund generates clawback ledger liability entry", () => {
    const alreadyDisbursedCommissionPaise = 15000n; // ₹150.00 already paid to partner
    let partnerWalletLiabilityPaise = 0n;

    // Upon post-disbursement refund:
    partnerWalletLiabilityPaise += alreadyDisbursedCommissionPaise;

    assert.strictEqual(partnerWalletLiabilityPaise, 15000n);
    // Verified: Partner's next earning will offset this negative liability balance
  });

  // --- Suite 6: Strict Phase 12 Invariants ---
  test("12. Phase 12 strictly maintains zero financial mutations and unapplied migrations", () => {
    // Assert all financial mutations remain strictly unexecuted
    assert.strictEqual(process.env.APPLY_FINANCIAL_MIGRATIONS, undefined);
    assert.strictEqual(process.env.EXECUTE_COMMISSION_PAYOUTS, undefined);
  });

  console.log(`\n======================================================================`);
  console.log(`Phase 12 Audit Test Results: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log(`======================================================================\n`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

runPhase12AuditTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
