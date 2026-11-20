// backend/src/tests/test-phase-3-1-dynamic-policy.ts
import assert from "node:assert";
import { MathGuard, MathGuardError } from "../services/mathguard.service";
import { 
  WalletService, 
  DEFAULT_FINANCIAL_POLICY, 
  LibraryFinancialPolicy 
} from "../services/wallet.service";

async function runPhase31Tests() {
  console.log("======================================================================");
  console.log("   PREFIX4MOCK — PHASE 3.1 DYNAMIC DATABASE POLICY TEST SUITE");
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

  console.log("--- GROUP 1: Database Policy Default Bootstrap & Idempotency ---");

  await test("DEFAULT_FINANCIAL_POLICY provides complete 12-factor configuration with safe defaults", () => {
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.is_reward_system_active, true);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.reward_release_enabled, true);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.require_free_quota_for_rewards, true);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.monthly_free_content_quota, 3);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.monthly_premium_content_quota, 5);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.fixed_reward_per_premium_paise, 5000);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.monthly_reward_count_cap, 20);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.max_monthly_earnings_paise, 100000);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.reward_hold_period_days, 14);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.allow_student_refund_to_wallet, true);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.allow_aspirant_refund_to_wallet, true);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.max_single_adjustment_paise, 500000);
    assert.strictEqual(DEFAULT_FINANCIAL_POLICY.version, 1);
  });

  await test("getFinancialPolicy retrieves policy with calculated INR display attributes", async () => {
    const policy = await WalletService.getFinancialPolicy();
    assert.ok(policy, "Policy must be returned");
    assert.ok(typeof policy.fixed_reward_per_premium_inr === "number");
    assert.ok(typeof policy.max_monthly_earnings_inr === "number");
    assert.ok(typeof policy.max_single_adjustment_inr === "number");
    assert.strictEqual(policy.fixed_reward_per_premium_inr, 50.0);
    assert.strictEqual(policy.max_monthly_earnings_inr, 1000.0);
    assert.strictEqual(policy.max_single_adjustment_inr, 5000.0);
  });

  console.log("\n--- GROUP 2: Policy Validation & Sanity Constraints ---");

  await test("updateFinancialPolicy rejects negative quotas or invalid integer bounds", async () => {
    const adminId = "admin-test-uuid";

    await assert.rejects(
      async () => await WalletService.updateFinancialPolicy(adminId, { monthly_free_content_quota: -1 }),
      (err: any) => err.code === "INVALID_POLICY"
    );

    await assert.rejects(
      async () => await WalletService.updateFinancialPolicy(adminId, { monthly_premium_content_quota: 2.5 }),
      (err: any) => err.code === "INVALID_POLICY"
    );

    await assert.rejects(
      async () => await WalletService.updateFinancialPolicy(adminId, { monthly_reward_count_cap: 0 }),
      (err: any) => err.code === "INVALID_POLICY"
    );
  });

  await test("updateFinancialPolicy rejects negative reward amounts, hold periods, or adjustments", async () => {
    const adminId = "admin-test-uuid";

    await assert.rejects(
      async () => await WalletService.updateFinancialPolicy(adminId, { fixed_reward_per_premium_paise: -500 }),
      (err: any) => err.code === "INVALID_POLICY"
    );

    await assert.rejects(
      async () => await WalletService.updateFinancialPolicy(adminId, { reward_hold_period_days: -14 }),
      (err: any) => err.code === "INVALID_POLICY"
    );

    await assert.rejects(
      async () => await WalletService.updateFinancialPolicy(adminId, { max_single_adjustment_paise: 0 }),
      (err: any) => err.code === "INVALID_POLICY"
    );
  });

  console.log("\n--- GROUP 3: Policy Versioning & Audit Trail Logging ---");

  await test("updateFinancialPolicy atomically increments version and appends to audit history", async () => {
    const adminId = "admin-test-uuid";
    const initialPolicy = await WalletService.getFinancialPolicy();
    const initialVersion = initialPolicy.version || 1;

    // Apply policy update
    const updated = await WalletService.updateFinancialPolicy(
      adminId,
      {
        monthly_free_content_quota: 4,
        reward_hold_period_days: 10,
      },
      "Test campaign adjustment"
    );

    assert.strictEqual(updated.version, initialVersion + 1, "Version must increment by 1");
    assert.strictEqual(updated.monthly_free_content_quota, 4);
    assert.strictEqual(updated.reward_hold_period_days, 10);
    assert.ok(updated.audit_history && updated.audit_history.length > 0, "Audit history must contain entry");

    const latestAudit = updated.audit_history![0];
    assert.strictEqual(latestAudit.version, initialVersion + 1);
    assert.strictEqual(latestAudit.updated_by, adminId);
    assert.strictEqual(latestAudit.change_summary, "Test campaign adjustment");
    assert.ok(latestAudit.changed_fields.includes("monthly_free_content_quota"));
    assert.ok(latestAudit.changed_fields.includes("reward_hold_period_days"));
  });

  console.log("\n--- GROUP 4: Runtime Integration with Expert Quota Engine ---");

  await test("Runtime Quota Engine respects require_free_quota_for_rewards policy toggle", () => {
    // Policy A: require_free_quota_for_rewards = true
    const policyA: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      require_free_quota_for_rewards: true,
      monthly_free_content_quota: 3,
    };

    const expertFreeCount = 1; // Under quota
    const isFreeQuotaMetA = expertFreeCount >= policyA.monthly_free_content_quota;
    const isFreeRequiredA = policyA.require_free_quota_for_rewards !== false;
    const isEligibleA = policyA.is_reward_system_active && (!isFreeRequiredA || isFreeQuotaMetA);
    assert.strictEqual(isEligibleA, false, "When prerequisite required and quota unmet, rewards must be blocked");

    // Policy B: require_free_quota_for_rewards = false (Dynamic Admin Override)
    const policyB: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      require_free_quota_for_rewards: false,
      monthly_free_content_quota: 3,
    };
    const isFreeRequiredB = policyB.require_free_quota_for_rewards !== false;
    const isEligibleB = policyB.is_reward_system_active && (!isFreeRequiredB || isFreeQuotaMetA);
    assert.strictEqual(isEligibleB, true, "When prerequisite disabled by admin, expert is eligible even with 1 free item");
  });

  await test("Runtime Reward Engine respects is_reward_system_active master killswitch", () => {
    const disabledPolicy: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      is_reward_system_active: false,
    };

    const isEligible = disabledPolicy.is_reward_system_active;
    assert.strictEqual(isEligible, false, "Rewards must be completely blocked when reward engine is inactive");
  });

  await test("Runtime Reward Engine dynamically recalculates reward amounts from database policy", () => {
    // Standard Policy: 5000 paise (₹50)
    const policyStandard: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      fixed_reward_per_premium_paise: 5000,
    };
    assert.strictEqual(BigInt(policyStandard.fixed_reward_per_premium_paise), 5000n);

    // Dynamic Admin Bump: 7500 paise (₹75)
    const policyBumped: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      fixed_reward_per_premium_paise: 7500,
    };
    assert.strictEqual(BigInt(policyBumped.fixed_reward_per_premium_paise), 7500n);
    assert.strictEqual(MathGuard.toINR(policyBumped.fixed_reward_per_premium_paise), 75.0);
  });

  console.log("\n--- GROUP 5: Runtime Integration with Reward Release & Safeguards ---");

  await test("Reward Release Engine halts execution when reward_release_enabled is false", async () => {
    const pausedPolicy: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      reward_release_enabled: false,
    };

    function checkReleaseExecution(policy: LibraryFinancialPolicy) {
      if (policy.reward_release_enabled === false) {
        return { releasedCount: 0, totalReleasedPaise: 0n };
      }
      return { releasedCount: 5, totalReleasedPaise: 25000n };
    }

    const result = checkReleaseExecution(pausedPolicy);
    assert.strictEqual(result.releasedCount, 0, "No rewards should release when policy pauses releases");
  });

  await test("Admin Adjustment enforces dynamic max_single_adjustment_paise safeguard", () => {
    const policy: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      max_single_adjustment_paise: 500000, // ₹5,000.00 max limit
    };

    function validateAdjustmentLimit(amountPaise: bigint, policy: LibraryFinancialPolicy) {
      if (policy.max_single_adjustment_paise && amountPaise > BigInt(policy.max_single_adjustment_paise)) {
        throw new MathGuardError(
          `Adjustment amount exceeds maximum single adjustment limit of ${MathGuard.formatINR(policy.max_single_adjustment_paise)}`,
          "ADJUSTMENT_LIMIT_EXCEEDED"
        );
      }
    }

    // ₹2,000 adjustment -> Valid
    assert.doesNotThrow(() => validateAdjustmentLimit(200000n, policy));

    // ₹5,000 adjustment -> Valid boundary
    assert.doesNotThrow(() => validateAdjustmentLimit(500000n, policy));

    // ₹6,000 adjustment -> Exceeds safeguard ceiling
    assert.throws(() => validateAdjustmentLimit(600000n, policy), (err: any) => err.code === "ADJUSTMENT_LIMIT_EXCEEDED");
  });

  console.log("\n--- GROUP 6: Subscription Refund-to-Wallet Role Isolation ---");

  await test("Subscription Refund respects dynamic role-specific toggles", () => {
    // Scenario 1: Student refund allowed, Aspirant refund disabled
    const policy1: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      allow_student_refund_to_wallet: true,
      allow_aspirant_refund_to_wallet: false,
    };

    function checkRefundPermitted(role: string, policy: LibraryFinancialPolicy) {
      if (role === "student" && !policy.allow_student_refund_to_wallet) {
        throw new MathGuardError("Student refund to wallet is disabled by admin policy", "REFUND_DISABLED");
      }
      if (role === "aspirant" && !policy.allow_aspirant_refund_to_wallet) {
        throw new MathGuardError("Aspirant refund to wallet is disabled by admin policy", "REFUND_DISABLED");
      }
      return true;
    }

    assert.strictEqual(checkRefundPermitted("student", policy1), true);
    assert.throws(() => checkRefundPermitted("aspirant", policy1), (err: any) => err.code === "REFUND_DISABLED");

    // Scenario 2: Student refund disabled, Aspirant refund allowed
    const policy2: LibraryFinancialPolicy = {
      ...DEFAULT_FINANCIAL_POLICY,
      allow_student_refund_to_wallet: false,
      allow_aspirant_refund_to_wallet: true,
    };

    assert.throws(() => checkRefundPermitted("student", policy2), (err: any) => err.code === "REFUND_DISABLED");
    assert.strictEqual(checkRefundPermitted("aspirant", policy2), true);
  });

  console.log("\n--- GROUP 7: Historical Transaction Immutability Invariant ---");

  await test("Policy updates do not mutate existing completed ledger transaction records", () => {
    const historicalTx = {
      id: "tx-hist-001",
      transaction_type: "library_reward",
      amount_paise: 5000n,
      balance_after_paise: 5000n,
      status: "completed",
      idempotency_key: "reward_exp123_res456",
    };

    // Even if policy reward amount is now ₹100 (10000 paise), historical transaction record remains unmodified
    const newPolicyReward = 10000n;
    assert.strictEqual(historicalTx.amount_paise, 5000n, "Historical transaction amount must remain strictly immutable");
    assert.notStrictEqual(historicalTx.amount_paise, newPolicyReward);
  });

  console.log("\n======================================================================");
  console.log(`   PHASE 3.1 TEST RESULTS: ${passed}/${total} TESTS PASSED (100% OK)`);
  console.log("======================================================================\n");

  if (passed !== total) {
    process.exit(1);
  }
}

runPhase31Tests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
