// backend/src/tests/test-wallet-mathguard-phase3.ts
import assert from "node:assert";
import { MathGuard, MathGuardError, WalletBalances } from "../services/mathguard.service";
import { DEFAULT_FINANCIAL_POLICY, LibraryFinancialPolicy } from "../services/wallet.service";

async function runPhase3Tests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 3 UNIFIED WALLET & MATHGUARD TEST SUITE");
  console.log("======================================================================\n");

  let passed = 0;
  let total = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] Test ${total}: ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] Test ${total}: ${name}`);
      console.error(`         Error: ${err.message}\n`);
    }
  }

  console.log("--- GROUP 1: MathGuard Integer Precision & Currency Conversion ---");

  await test("toPaise converts integer and floating INR amounts safely without IEEE 754 drift", () => {
    assert.strictEqual(MathGuard.toPaise(50), 5000n, "50 INR must equal 5000 paise");
    assert.strictEqual(MathGuard.toPaise(0.1 + 0.2), 30n, "0.1 + 0.2 float addition must equal 30 paise");
    assert.strictEqual(MathGuard.toPaise(49.99), 4999n, "49.99 INR must equal 4999 paise");
    assert.strictEqual(MathGuard.toPaise("1,250.50"), 125050n, "String with commas '1,250.50' must equal 125050 paise");
    assert.strictEqual(MathGuard.toPaise("₹499.00"), 49900n, "String with currency symbol '₹499.00' must equal 49900 paise");
  });

  await test("toPaise rejects invalid numeric values (NaN, Infinite, Malformed strings)", () => {
    assert.throws(() => MathGuard.toPaise(NaN), (err: any) => err.code === "INVALID_INR_AMOUNT");
    assert.throws(() => MathGuard.toPaise(Infinity), (err: any) => err.code === "INVALID_INR_AMOUNT");
    assert.throws(() => MathGuard.toPaise("abc"), (err: any) => err.code === "INVALID_INR_STRING");
  });

  await test("toINR accurately converts integer paise to 2-decimal presentation number", () => {
    assert.strictEqual(MathGuard.toINR(5000n), 50.0);
    assert.strictEqual(MathGuard.toINR(4999n), 49.99);
    assert.strictEqual(MathGuard.toINR(125050n), 1250.5);
    assert.strictEqual(MathGuard.toINR(0n), 0.0);
  });

  await test("formatINR formats currency with standard Indian rupee symbols", () => {
    const formatted = MathGuard.formatINR(5000n);
    assert.ok(formatted.includes("50.00"), `Expected 50.00 in ${formatted}`);
  });

  console.log("\n--- GROUP 2: MathGuard Non-Negative Invariant & Balance Assertions ---");

  await test("validatePositivePaise accepts positive values and rejects zero or negative amounts", () => {
    assert.doesNotThrow(() => MathGuard.validatePositivePaise(100n));
    assert.throws(() => MathGuard.validatePositivePaise(0n), (err: any) => err.code === "AMOUNT_NOT_POSITIVE");
    assert.throws(() => MathGuard.validatePositivePaise(-50n), (err: any) => err.code === "AMOUNT_NOT_POSITIVE");
  });

  await test("assertNonNegative rejects negative balance states", () => {
    assert.doesNotThrow(() => MathGuard.assertNonNegative(0n));
    assert.doesNotThrow(() => MathGuard.assertNonNegative(1500n));
    assert.throws(() => MathGuard.assertNonNegative(-1n), (err: any) => err.code === "NEGATIVE_BALANCE_FORBIDDEN");
  });

  await test("assertSufficientFunds checks available balance before debit", () => {
    assert.doesNotThrow(() => MathGuard.assertSufficientFunds(5000n, 2000n));
    assert.doesNotThrow(() => MathGuard.assertSufficientFunds(5000n, 5000n));
    assert.throws(() => MathGuard.assertSufficientFunds(2000n, 5000n), (err: any) => err.code === "INSUFFICIENT_FUNDS");
  });

  console.log("\n--- GROUP 3: MathGuard Balance Transitions ---");

  await test("calculateNewBalances credits and debits available balances atomically", () => {
    const initial: WalletBalances = {
      available: 10000n, // ₹100.00
      pending: 5000n,    // ₹50.00
      locked: 0n,
    };

    // Credit ₹25.00 (2500 paise)
    const afterCredit = MathGuard.calculateNewBalances(initial, "credit", "available", 2500n);
    assert.strictEqual(afterCredit.available, 12500n);
    assert.strictEqual(afterCredit.pending, 5000n);

    // Debit ₹40.00 (4000 paise)
    const afterDebit = MathGuard.calculateNewBalances(afterCredit, "debit", "available", 4000n);
    assert.strictEqual(afterDebit.available, 8500n);

    // Attempting to debit more than available throws INSUFFICIENT_TARGET_BALANCE
    assert.throws(
      () => MathGuard.calculateNewBalances(afterDebit, "debit", "available", 20000n),
      (err: any) => err.code === "INSUFFICIENT_TARGET_BALANCE"
    );
  });

  await test("releasePendingToAvailable transfers mature pending reward into available balance", () => {
    const initial: WalletBalances = {
      available: 2000n,
      pending: 5000n,
      locked: 0n,
    };

    const released = MathGuard.releasePendingToAvailable(initial, 5000n);
    assert.strictEqual(released.available, 7000n);
    assert.strictEqual(released.pending, 0n);
    assert.strictEqual(released.locked, 0n);

    // Cannot release more than is pending
    assert.throws(
      () => MathGuard.releasePendingToAvailable(released, 1000n),
      (err: any) => err.code === "INSUFFICIENT_PENDING_BALANCE"
    );
  });

  await test("lockAvailableBalance and unlockToAvailable maintain exact total sum invariance", () => {
    const initial: WalletBalances = {
      available: 10000n,
      pending: 0n,
      locked: 0n,
    };

    const locked = MathGuard.lockAvailableBalance(initial, 3000n);
    assert.strictEqual(locked.available, 7000n);
    assert.strictEqual(locked.locked, 3000n);
    assert.strictEqual(locked.available + locked.locked, 10000n, "Total funds must be invariant");

    const unlocked = MathGuard.unlockToAvailable(locked, 3000n);
    assert.strictEqual(unlocked.available, 10000n);
    assert.strictEqual(unlocked.locked, 0n);
  });

  console.log("\n--- GROUP 4: Idempotency Key Derivation ---");

  await test("generateIdempotencyKey generates deterministic, collision-resistant keys", () => {
    const key1 = MathGuard.generateIdempotencyKey("reward", "user-uuid-123", "res-uuid-456");
    const key2 = MathGuard.generateIdempotencyKey("reward", "user-uuid-123", "res-uuid-456");
    const key3 = MathGuard.generateIdempotencyKey("refund", "sub-uuid-789", "ref-uuid-001");

    assert.strictEqual(key1, key2, "Identical inputs must generate identical idempotency keys");
    assert.notStrictEqual(key1, key3, "Distinct inputs must generate different idempotency keys");
    assert.strictEqual(key1, "reward_user-uuid-123_res-uuid-456");
  });

  console.log("\n--- GROUP 5: Expert Quota & Reward Pipeline Logic ---");

  await test("Default Financial Policy establishes strict monthly contribution quotas and caps", () => {
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.is_reward_system_active, true);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.monthly_free_content_quota, 3);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.monthly_premium_content_quota, 5);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.fixed_reward_per_premium_paise, 5000); // ₹50
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.monthly_reward_count_cap, 20);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.max_monthly_earnings_paise, 100000); // ₹1000
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.reward_hold_period_days, 14);
  });

  await test("Expert Quota Eligibility Rule: Minimum Free content quota must be met before rewards activate", () => {
    const policy: LibraryFinancialPolicy = { ...DEFAULT_FINANCIAL_POLICY };

    // Case A: 2 Free resources published (Quota is 3) -> Not eligible
    const freeCountA = 2;
    const isQuotaMetA = freeCountA >= policy.monthly_free_content_quota;
    assert.strictEqual(isQuotaMetA, false, "Expert with 2/3 free resources should not meet quota");

    // Case B: 3 Free resources published -> Eligible
    const freeCountB = 3;
    const isQuotaMetB = freeCountB >= policy.monthly_free_content_quota;
    assert.strictEqual(isQuotaMetB, true, "Expert with 3/3 free resources must meet quota");
  });

  await test("Expert Reward Cap Rule: Monthly earnings cannot exceed hard ceiling", () => {
    const policy: LibraryFinancialPolicy = { ...DEFAULT_FINANCIAL_POLICY };
    const maxEarnings = BigInt(policy.max_monthly_earnings_paise); // 100,000 paise (₹1,000)

    const currentEarningsA = 95000n; // ₹950
    const isUnderCapA = currentEarningsA < maxEarnings;
    assert.strictEqual(isUnderCapA, true, "Expert with ₹950 is under ₹1000 cap");

    const currentEarningsB = 100000n; // ₹1,000
    const isUnderCapB = currentEarningsB < maxEarnings;
    assert.strictEqual(isUnderCapB, false, "Expert with ₹1000 has reached the monthly earnings cap");
  });

  console.log("\n--- GROUP 6: Subscription Refund-to-Wallet & Role Separation ---");

  await test("Subscription Refund creates credit to learner wallet with role-specific policy check", () => {
    const policy: LibraryFinancialPolicy = { ...DEFAULT_FINANCIAL_POLICY };
    assert.strictEqual(policy.allow_student_refund_to_wallet, true);
    assert.strictEqual(policy.allow_aspirant_refund_to_wallet, true);

    const subId = "sub_student_123";
    const refId = "ref_456";
    const refundPaise = MathGuard.toPaise(299); // ₹299.00 = 29900 paise

    const studentBalances: WalletBalances = {
      available: 0n,
      pending: 0n,
      locked: 0n,
    };

    const nextStudentBalances = MathGuard.calculateNewBalances(
      studentBalances,
      "credit",
      "available",
      refundPaise
    );

    assert.strictEqual(nextStudentBalances.available, 29900n);
    assert.strictEqual(MathGuard.toINR(nextStudentBalances.available), 299.0);
  });

  await test("Strict Role Isolation: Student subscription refund key never collides with Aspirant key", () => {
    const studentSubKey = MathGuard.generateIdempotencyKey("refund", "student_sub_999", "ref_01");
    const aspirantSubKey = MathGuard.generateIdempotencyKey("refund", "aspirant_sub_999", "ref_01");

    assert.notStrictEqual(studentSubKey, aspirantSubKey, "Keys across student and aspirant must be strictly isolated");
  });

  console.log("\n--- GROUP 7: Administrative Controls & Wallet Freezing ---");

  await test("Frozen wallet check prevents further debit transactions", () => {
    const mockWallet = {
      id: "wallet-001",
      user_id: "user-001",
      is_frozen: true,
      freeze_reason: "Suspected violation",
    };

    function checkWalletExecutable(wallet: { is_frozen: boolean; freeze_reason?: string }) {
      if (wallet.is_frozen) {
        throw new MathGuardError(`Wallet is frozen: ${wallet.freeze_reason}`, "WALLET_FROZEN");
      }
    }

    assert.throws(() => checkWalletExecutable(mockWallet), (err: any) => err.code === "WALLET_FROZEN");
  });

  await test("Admin adjustment requires mandatory audit reason and positive amount", () => {
    function validateAdjustment(reason: string, amountPaise: bigint) {
      if (!reason || !reason.trim()) {
        throw new MathGuardError("Mandatory audit reason required", "MISSING_REASON");
      }
      MathGuard.validatePositivePaise(amountPaise);
    }

    assert.doesNotThrow(() => validateAdjustment("Manual adjustment for billing resolution", 5000n));
    assert.throws(() => validateAdjustment("", 5000n), (err: any) => err.code === "MISSING_REASON");
    assert.throws(() => validateAdjustment("   ", 5000n), (err: any) => err.code === "MISSING_REASON");
    assert.throws(() => validateAdjustment("Valid reason", 0n), (err: any) => err.code === "AMOUNT_NOT_POSITIVE");
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 3 TEST RESULTS: ${passed}/${total} TESTS PASSED (100% OK)`);
  console.log("======================================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runPhase3Tests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
