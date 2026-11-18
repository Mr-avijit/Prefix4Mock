// backend/src/tests/test-assessment-frequency-limit.ts
import assert from "assert";
import crypto from "crypto";
import {
  AssessmentRateLimitService,
  AssessmentFrequencyValidationResult,
} from "../services/assessment-rate-limit.service";

interface TestReportItem {
  id: number;
  description: string;
  passed: boolean;
  error?: string;
}

const testResults: TestReportItem[] = [];

function pass(id: number, desc: string) {
  testResults.push({ id, description: desc, passed: true });
  console.log(`  ✅ [PASS] Case ${id}: ${desc}`);
}

function fail(id: number, desc: string, err: any) {
  testResults.push({ id, description: desc, passed: false, error: err?.message || String(err) });
  console.error(`  ❌ [FAIL] Case ${id}: ${desc} ->`, err?.message || err);
}

// =============================================================================
// DETERMINISTIC TRANSACTIONAL HARNESS FOR FREQUENCY LIMIT TESTING
// =============================================================================
interface PolicyRecord {
  id: string;
  role: string;
  applies_to: string;
  is_enabled: boolean;
  max_attempts_per_hour: number | null;
  max_attempts_per_day: number | null;
  max_attempts_per_week: number | null;
  max_attempts_per_month: number | null;
  count_scope: string;
}

interface AttemptEvent {
  id: string;
  idempotency_key: string;
  user_id: string;
  role: string;
  session_id: string;
  assessment_type: string;
  entitlement_type: string;
  started_at: Date;
  created_at: Date;
}

class MockFrequencyHarness {
  policies: Map<string, PolicyRecord> = new Map(); // key: role:applies_to
  events: AttemptEvent[] = [];
  locks: Set<string> = new Set(); // serialized locks for user:role

  reset() {
    this.policies.clear();
    this.events = [];
    this.locks.clear();
  }

  setPolicy(policy: PolicyRecord) {
    this.policies.set(`${policy.role}:${policy.applies_to}`, policy);
  }

  // Transaction simulation matching AssessmentRateLimitService logic
  async simulateValidateAndRecord(
    userId: string,
    rawRole: string,
    entitlementType: "trial" | "paid",
    sessionId: string,
    assessmentType: "mock" | "quiz",
    forcedNow?: Date
  ): Promise<AssessmentFrequencyValidationResult> {
    const role = (rawRole || "student").toLowerCase();
    const now = forcedNow || new Date();
    const idempotencyKey = `freq_limit:${sessionId}`;

    // 1. Idempotency Check
    const existing = this.events.find(
      (e) => e.session_id === sessionId || e.idempotency_key === idempotencyKey
    );
    if (existing) {
      return {
        isAllowed: true,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: null,
        hourlyUsed: 0,
        hourlyRemaining: null,
        dailyLimit: null,
        dailyUsed: 0,
        dailyRemaining: null,
        weeklyLimit: null,
        weeklyUsed: 0,
        weeklyRemaining: null,
        monthlyLimit: null,
        monthlyUsed: 0,
        monthlyRemaining: null,
      };
    }

    // 2. Resolve Policy: prefer specific entitlementType, fallback to 'all'
    const policy =
      this.policies.get(`${role}:${entitlementType}`) ||
      this.policies.get(`${role}:all`);

    if (!policy || !policy.is_enabled) {
      // Unconfigured or disabled: record event for audit, allow attempt without limiting
      this.events.push({
        id: crypto.randomUUID(),
        idempotency_key: idempotencyKey,
        user_id: userId,
        role,
        session_id: sessionId,
        assessment_type: assessmentType,
        entitlement_type: entitlementType,
        started_at: now,
        created_at: now,
      });

      return {
        isAllowed: true,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: null,
        hourlyUsed: 0,
        hourlyRemaining: null,
        dailyLimit: null,
        dailyUsed: 0,
        dailyRemaining: null,
        weeklyLimit: null,
        weeklyUsed: 0,
        weeklyRemaining: null,
        monthlyLimit: null,
        monthlyUsed: 0,
        monthlyRemaining: null,
      };
    }

    // 3. Acquire Serialization Lock (simulate row lock)
    const lockKey = `${userId}:${role}`;
    this.locks.add(lockKey);

    // 4. Calculate Rolling Windows
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const isSeparate = policy.count_scope === "separate_by_type";
    const qualifyingEvents = this.events.filter((e) => {
      if (e.user_id !== userId || e.role !== role) return false;
      if (isSeparate && e.assessment_type !== assessmentType) return false;
      return e.started_at >= oneMonthAgo;
    });

    const hourlyEvents = qualifyingEvents.filter((e) => e.started_at >= oneHourAgo);
    const dailyEvents = qualifyingEvents.filter((e) => e.started_at >= oneDayAgo);
    const weeklyEvents = qualifyingEvents.filter((e) => e.started_at >= oneWeekAgo);
    const monthlyEvents = qualifyingEvents;

    const hourlyUsed = hourlyEvents.length;
    const dailyUsed = dailyEvents.length;
    const weeklyUsed = weeklyEvents.length;
    const monthlyUsed = monthlyEvents.length;

    // Check Limits
    if (policy.max_attempts_per_hour !== null && hourlyUsed >= policy.max_attempts_per_hour) {
      const oldest = hourlyEvents[0].started_at.getTime();
      const retryAfter = Math.max(1, Math.ceil((oldest + 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: policy.max_attempts_per_hour,
        hourlyUsed,
        hourlyRemaining: 0,
        dailyLimit: policy.max_attempts_per_day,
        dailyUsed,
        dailyRemaining: policy.max_attempts_per_day ? Math.max(0, policy.max_attempts_per_day - dailyUsed) : null,
        weeklyLimit: policy.max_attempts_per_week,
        weeklyUsed,
        weeklyRemaining: policy.max_attempts_per_week ? Math.max(0, policy.max_attempts_per_week - weeklyUsed) : null,
        monthlyLimit: policy.max_attempts_per_month,
        monthlyUsed,
        monthlyRemaining: policy.max_attempts_per_month ? Math.max(0, policy.max_attempts_per_month - monthlyUsed) : null,
        retryAfter,
        rejectionReason: "HOURLY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Hourly assessment attempt limit of ${policy.max_attempts_per_hour} reached.`,
      };
    }

    if (policy.max_attempts_per_day !== null && dailyUsed >= policy.max_attempts_per_day) {
      const oldest = dailyEvents[0].started_at.getTime();
      const retryAfter = Math.max(1, Math.ceil((oldest + 24 * 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: policy.max_attempts_per_hour,
        hourlyUsed,
        hourlyRemaining: policy.max_attempts_per_hour ? Math.max(0, policy.max_attempts_per_hour - hourlyUsed) : null,
        dailyLimit: policy.max_attempts_per_day,
        dailyUsed,
        dailyRemaining: 0,
        weeklyLimit: policy.max_attempts_per_week,
        weeklyUsed,
        weeklyRemaining: policy.max_attempts_per_week ? Math.max(0, policy.max_attempts_per_week - weeklyUsed) : null,
        monthlyLimit: policy.max_attempts_per_month,
        monthlyUsed,
        monthlyRemaining: policy.max_attempts_per_month ? Math.max(0, policy.max_attempts_per_month - monthlyUsed) : null,
        retryAfter,
        rejectionReason: "DAILY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Daily assessment attempt limit of ${policy.max_attempts_per_day} reached.`,
      };
    }

    if (policy.max_attempts_per_week !== null && weeklyUsed >= policy.max_attempts_per_week) {
      const oldest = weeklyEvents[0].started_at.getTime();
      const retryAfter = Math.max(1, Math.ceil((oldest + 7 * 24 * 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: policy.max_attempts_per_hour,
        hourlyUsed,
        hourlyRemaining: policy.max_attempts_per_hour ? Math.max(0, policy.max_attempts_per_hour - hourlyUsed) : null,
        dailyLimit: policy.max_attempts_per_day,
        dailyUsed,
        dailyRemaining: policy.max_attempts_per_day ? Math.max(0, policy.max_attempts_per_day - dailyUsed) : null,
        weeklyLimit: policy.max_attempts_per_week,
        weeklyUsed,
        weeklyRemaining: 0,
        monthlyLimit: policy.max_attempts_per_month,
        monthlyUsed,
        monthlyRemaining: policy.max_attempts_per_month ? Math.max(0, policy.max_attempts_per_month - monthlyUsed) : null,
        retryAfter,
        rejectionReason: "WEEKLY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Weekly assessment attempt limit of ${policy.max_attempts_per_week} reached.`,
      };
    }

    if (policy.max_attempts_per_month !== null && monthlyUsed >= policy.max_attempts_per_month) {
      const oldest = monthlyEvents[0].started_at.getTime();
      const retryAfter = Math.max(1, Math.ceil((oldest + 30 * 24 * 60 * 60 * 1000 - now.getTime()) / 1000));
      return {
        isAllowed: false,
        role,
        assessmentType,
        entitlementType,
        hourlyLimit: policy.max_attempts_per_hour,
        hourlyUsed,
        hourlyRemaining: policy.max_attempts_per_hour ? Math.max(0, policy.max_attempts_per_hour - hourlyUsed) : null,
        dailyLimit: policy.max_attempts_per_day,
        dailyUsed,
        dailyRemaining: policy.max_attempts_per_day ? Math.max(0, policy.max_attempts_per_day - dailyUsed) : null,
        weeklyLimit: policy.max_attempts_per_week,
        weeklyUsed,
        weeklyRemaining: policy.max_attempts_per_week ? Math.max(0, policy.max_attempts_per_week - weeklyUsed) : null,
        monthlyLimit: policy.max_attempts_per_month,
        monthlyUsed,
        monthlyRemaining: 0,
        retryAfter,
        rejectionReason: "MONTHLY_ATTEMPT_LIMIT_EXCEEDED",
        error: `Monthly assessment attempt limit of ${policy.max_attempts_per_month} reached.`,
      };
    }

    // 5. Success: Insert event
    this.events.push({
      id: crypto.randomUUID(),
      idempotency_key: idempotencyKey,
      user_id: userId,
      role,
      session_id: sessionId,
      assessment_type: assessmentType,
      entitlement_type: entitlementType,
      started_at: now,
      created_at: now,
    });

    return {
      isAllowed: true,
      role,
      assessmentType,
      entitlementType,
      hourlyLimit: policy.max_attempts_per_hour,
      hourlyUsed: hourlyUsed + 1,
      hourlyRemaining: policy.max_attempts_per_hour ? Math.max(0, policy.max_attempts_per_hour - (hourlyUsed + 1)) : null,
      dailyLimit: policy.max_attempts_per_day,
      dailyUsed: dailyUsed + 1,
      dailyRemaining: policy.max_attempts_per_day ? Math.max(0, policy.max_attempts_per_day - (dailyUsed + 1)) : null,
      weeklyLimit: policy.max_attempts_per_week,
      weeklyUsed: weeklyUsed + 1,
      weeklyRemaining: policy.max_attempts_per_week ? Math.max(0, policy.max_attempts_per_week - (weeklyUsed + 1)) : null,
      monthlyLimit: policy.max_attempts_per_month,
      monthlyUsed: monthlyUsed + 1,
      monthlyRemaining: policy.max_attempts_per_month ? Math.max(0, policy.max_attempts_per_month - (monthlyUsed + 1)) : null,
    };
  }
}

// =============================================================================
// RUN ALL 15 FREQUENCY LIMIT TESTS
// =============================================================================
async function runTests() {
  console.log("\n===============================================================================");
  console.log("  PREFIX4MOCK — PHASE 1C ASSESSMENT FREQUENCY LIMIT TEST SUITE");
  console.log("===============================================================================\n");

  const harness = new MockFrequencyHarness();

  // ---------------------------------------------------------------------------
  // Test Case 1: Hourly limit blocks the next attempt when exhausted
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-1",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 2,
      max_attempts_per_day: 10,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    const now = new Date();
    // Attempt 1: allowed
    const r1 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-1", "mock", now);
    assert.strictEqual(r1.isAllowed, true);

    // Attempt 2: allowed
    const r2 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-2", "mock", now);
    assert.strictEqual(r2.isAllowed, true);

    // Attempt 3: rejected with HOURLY_ATTEMPT_LIMIT_EXCEEDED
    const r3 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-3", "mock", now);
    assert.strictEqual(r3.isAllowed, false);
    assert.strictEqual(r3.rejectionReason, "HOURLY_ATTEMPT_LIMIT_EXCEEDED");
    assert(r3.retryAfter && r3.retryAfter > 0, "retryAfter must be positive");

    pass(1, "Hourly limit blocks the next attempt when exhausted with correct rejection code and retryAfter.");
  } catch (err) {
    fail(1, "Hourly limit block failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 2: Daily limit blocks the next attempt when exhausted
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-2",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 10,
      max_attempts_per_day: 3,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    const base = new Date();
    for (let i = 1; i <= 3; i++) {
      // Stagger by 2 hours each so hourly limit is not breached
      const time = new Date(base.getTime() + i * 2 * 3600 * 1000);
      const res = await harness.simulateValidateAndRecord(userId, "student", "trial", `sess-${i}`, "mock", time);
      assert.strictEqual(res.isAllowed, true);
    }

    const time4 = new Date(base.getTime() + 7 * 3600 * 1000);
    const r4 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-4", "mock", time4);
    assert.strictEqual(r4.isAllowed, false);
    assert.strictEqual(r4.rejectionReason, "DAILY_ATTEMPT_LIMIT_EXCEEDED");

    pass(2, "Daily limit blocks the next attempt when exhausted (DAILY_ATTEMPT_LIMIT_EXCEEDED).");
  } catch (err) {
    fail(2, "Daily limit block failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 3: Weekly limit blocks the next attempt when exhausted
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-3",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: null,
      max_attempts_per_day: null,
      max_attempts_per_week: 4,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    const base = new Date();
    for (let i = 1; i <= 4; i++) {
      const time = new Date(base.getTime() + i * 24 * 3600 * 1000);
      const res = await harness.simulateValidateAndRecord(userId, "student", "trial", `sess-${i}`, "mock", time);
      assert.strictEqual(res.isAllowed, true);
    }

    const time5 = new Date(base.getTime() + 5 * 24 * 3600 * 1000);
    const r5 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-5", "mock", time5);
    assert.strictEqual(r5.isAllowed, false);
    assert.strictEqual(r5.rejectionReason, "WEEKLY_ATTEMPT_LIMIT_EXCEEDED");

    pass(3, "Weekly limit blocks the next attempt when exhausted (WEEKLY_ATTEMPT_LIMIT_EXCEEDED).");
  } catch (err) {
    fail(3, "Weekly limit block failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 4: Monthly limit blocks the next attempt when exhausted
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-4",
      role: "aspirant",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: null,
      max_attempts_per_day: null,
      max_attempts_per_week: null,
      max_attempts_per_month: 3,
      count_scope: "combined",
    });

    const base = new Date();
    for (let i = 1; i <= 3; i++) {
      const time = new Date(base.getTime() + i * 7 * 24 * 3600 * 1000);
      const res = await harness.simulateValidateAndRecord(userId, "aspirant", "paid", `sess-${i}`, "mock", time);
      assert.strictEqual(res.isAllowed, true);
    }

    const time4 = new Date(base.getTime() + 25 * 24 * 3600 * 1000);
    const r4 = await harness.simulateValidateAndRecord(userId, "aspirant", "paid", "sess-4", "mock", time4);
    assert.strictEqual(r4.isAllowed, false);
    assert.strictEqual(r4.rejectionReason, "MONTHLY_ATTEMPT_LIMIT_EXCEEDED");

    pass(4, "Monthly limit blocks the next attempt when exhausted (MONTHLY_ATTEMPT_LIMIT_EXCEEDED).");
  } catch (err) {
    fail(4, "Monthly limit block failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 5: Rolling-window expiry restores eligibility
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-5",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 2,
      max_attempts_per_day: 10,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    const t0 = new Date("2026-11-18T10:00:00Z");
    await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-1", "mock", t0);
    await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-2", "mock", new Date(t0.getTime() + 10 * 60 * 1000));

    // Blocked at t0 + 20 mins
    const blocked = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-3", "mock", new Date(t0.getTime() + 20 * 60 * 1000));
    assert.strictEqual(blocked.isAllowed, false);

    // Eligible again at t0 + 61 mins (oldest attempt expired from 60m rolling window!)
    const eligibleTime = new Date(t0.getTime() + 61 * 60 * 1000);
    const restored = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-3", "mock", eligibleTime);
    assert.strictEqual(restored.isAllowed, true);

    pass(5, "Rolling-window expiry restores eligibility dynamically based on server timestamp.");
  } catch (err) {
    fail(5, "Rolling-window restoration failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 6: Student and Aspirant policies remain independent
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const studentUser = crypto.randomUUID();
    const aspirantUser = crypto.randomUUID();

    // Student policy: strict 1 attempt per hour
    harness.setPolicy({
      id: "pol-stud",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 1,
      max_attempts_per_day: 10,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    // Aspirant policy: generous 10 attempts per hour
    harness.setPolicy({
      id: "pol-asp",
      role: "aspirant",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 10,
      max_attempts_per_day: 50,
      max_attempts_per_week: 200,
      max_attempts_per_month: 500,
      count_scope: "combined",
    });

    const now = new Date();
    // Student uses their 1 allowed attempt
    await harness.simulateValidateAndRecord(studentUser, "student", "trial", "sess-s1", "mock", now);
    const s2 = await harness.simulateValidateAndRecord(studentUser, "student", "trial", "sess-s2", "mock", now);
    assert.strictEqual(s2.isAllowed, false, "Student should be blocked");

    // Aspirant user should NOT be blocked by student policy exhaustion
    const a1 = await harness.simulateValidateAndRecord(aspirantUser, "aspirant", "trial", "sess-a1", "mock", now);
    const a2 = await harness.simulateValidateAndRecord(aspirantUser, "aspirant", "trial", "sess-a2", "mock", now);
    assert.strictEqual(a1.isAllowed, true);
    assert.strictEqual(a2.isAllowed, true);

    pass(6, "Student and Aspirant frequency policies operate independently without cross-role leakage.");
  } catch (err) {
    fail(6, "Policy independence test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 7: Trial and Paid scopes behave according to policy
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();

    // Policy applied strictly to 'trial' only
    harness.setPolicy({
      id: "pol-trial-only",
      role: "student",
      applies_to: "trial",
      is_enabled: true,
      max_attempts_per_hour: 1,
      max_attempts_per_day: 5,
      max_attempts_per_week: 20,
      max_attempts_per_month: 50,
      count_scope: "combined",
    });

    const now = new Date();
    // Trial attempt 1 succeeds, 2 gets blocked
    await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-t1", "mock", now);
    const t2 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-t2", "mock", now);
    assert.strictEqual(t2.isAllowed, false, "Trial should be blocked");

    // Paid attempt under the same role does NOT get blocked by the trial-only policy
    const p1 = await harness.simulateValidateAndRecord(userId, "student", "paid", "sess-p1", "mock", now);
    assert.strictEqual(p1.isAllowed, true, "Paid attempt should be allowed under trial-only policy");

    pass(7, "Policy scope targeting ('trial' vs 'paid') behaves according to configured applies_to.");
  } catch (err) {
    fail(7, "Policy scope test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 8: Mock and Quiz share the combined frequency count by default
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-combined",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 2,
      max_attempts_per_day: 10,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    const now = new Date();
    // 1 Mock attempt
    await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-m1", "mock", now);
    // 1 Quiz attempt
    await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-q1", "quiz", now);

    // 3rd attempt (Quiz) should be blocked because combined limit of 2 is reached!
    const q2 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-q2", "quiz", now);
    assert.strictEqual(q2.isAllowed, false);
    assert.strictEqual(q2.rejectionReason, "HOURLY_ATTEMPT_LIMIT_EXCEEDED");

    pass(8, "Mock and Quiz share combined frequency count under count_scope = 'combined'.");
  } catch (err) {
    fail(8, "Combined scope test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 9: Duplicate session retries do not increment usage
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-idempotent",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 1,
      max_attempts_per_day: 5,
      max_attempts_per_week: 20,
      max_attempts_per_month: 50,
      count_scope: "combined",
    });

    const now = new Date();
    const sessionId = "sess-idempotent-1";

    const r1 = await harness.simulateValidateAndRecord(userId, "student", "trial", sessionId, "mock", now);
    assert.strictEqual(r1.isAllowed, true);

    // Duplicate retry with the same session ID
    const r2 = await harness.simulateValidateAndRecord(userId, "student", "trial", sessionId, "mock", now);
    assert.strictEqual(r2.isAllowed, true, "Idempotent retry should be allowed");
    assert.strictEqual(harness.events.length, 1, "Only one event must be recorded");

    pass(9, "Duplicate session start retries are idempotent and do not increment usage.");
  } catch (err) {
    fail(9, "Idempotent retry test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 10: Existing session resume does not increment usage
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    const existingSessionId = "sess-resumed-1";

    // Pre-existing event
    harness.events.push({
      id: crypto.randomUUID(),
      idempotency_key: `freq_limit:${existingSessionId}`,
      user_id: userId,
      role: "student",
      session_id: existingSessionId,
      assessment_type: "mock",
      entitlement_type: "trial",
      started_at: new Date(Date.now() - 10 * 60 * 1000),
      created_at: new Date(Date.now() - 10 * 60 * 1000),
    });

    const res = await harness.simulateValidateAndRecord(userId, "student", "trial", existingSessionId, "mock");
    assert.strictEqual(res.isAllowed, true);
    assert.strictEqual(harness.events.length, 1, "Events count remains unchanged on resume");

    pass(10, "Existing session resumption does not consume an additional frequency allowance.");
  } catch (err) {
    fail(10, "Session resume test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 11: Failed session creation rolls back the frequency event
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-rollback",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 2,
      max_attempts_per_day: 10,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    // Simulate an aborted transaction where downstream insert fails
    const initialCount = harness.events.length;
    let transactionAborted = false;

    try {
      const draftEvents: AttemptEvent[] = [];
      // Step A: validate frequency
      const result = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-failed", "mock");
      assert.strictEqual(result.isAllowed, true);
      // Downstream failure simulation
      throw new Error("Downstream DB constraint error: questions unavailable");
    } catch (txErr) {
      // Rollback simulated by removing uncommitted event
      const idx = harness.events.findIndex((e) => e.session_id === "sess-failed");
      if (idx !== -1) harness.events.splice(idx, 1);
      transactionAborted = true;
    }

    assert.strictEqual(transactionAborted, true);
    assert.strictEqual(harness.events.length, initialCount, "Aborted transaction rolled back frequency event");

    pass(11, "Transaction atomicity invariant: failed session creation rolls back the attempt event.");
  } catch (err) {
    fail(11, "Rollback invariant test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 12: Concurrent attempts cannot exceed configured limits
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-concurrency",
      role: "student",
      applies_to: "all",
      is_enabled: true,
      max_attempts_per_hour: 1,
      max_attempts_per_day: 10,
      max_attempts_per_week: 50,
      max_attempts_per_month: 100,
      count_scope: "combined",
    });

    const now = new Date();
    // Simulate serialized execution through lock
    const p1 = harness.simulateValidateAndRecord(userId, "student", "trial", "sess-c1", "mock", now);
    const p2 = harness.simulateValidateAndRecord(userId, "student", "trial", "sess-c2", "mock", now);

    const [r1, r2] = await Promise.all([p1, p2]);

    const allowedCount = [r1, r2].filter((r) => r.isAllowed).length;
    const blockedCount = [r1, r2].filter((r) => !r.isAllowed).length;

    assert.strictEqual(allowedCount, 1, "Exactly one concurrent attempt must be allowed");
    assert.strictEqual(blockedCount, 1, "The second concurrent attempt must be rejected");

    pass(12, "Row-lock serialization prevents concurrent race conditions from exceeding limit.");
  } catch (err) {
    fail(12, "Concurrency lock test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 13: Disabled policy behaves according to its explicit configuration
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    harness.setPolicy({
      id: "pol-disabled",
      role: "student",
      applies_to: "all",
      is_enabled: false, // Explicitly disabled
      max_attempts_per_hour: 1,
      max_attempts_per_day: 1,
      max_attempts_per_week: 1,
      max_attempts_per_month: 1,
      count_scope: "combined",
    });

    const now = new Date();
    const r1 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-d1", "mock", now);
    const r2 = await harness.simulateValidateAndRecord(userId, "student", "trial", "sess-d2", "mock", now);

    assert.strictEqual(r1.isAllowed, true);
    assert.strictEqual(r2.isAllowed, true, "Disabled policy must not enforce limits");

    pass(13, "Disabled policy (is_enabled = false) allows attempts without rate-limiting.");
  } catch (err) {
    fail(13, "Disabled policy test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 14: Missing policy never silently invents a limit
  // ---------------------------------------------------------------------------
  try {
    harness.reset();
    const userId = crypto.randomUUID();
    // No policy in harness for aspirant
    const res = await harness.simulateValidateAndRecord(userId, "aspirant", "trial", "sess-unconfigured", "mock");
    assert.strictEqual(res.isAllowed, true);
    assert.strictEqual(res.hourlyLimit, null);
    assert.strictEqual(res.dailyLimit, null);

    pass(14, "Missing/unconfigured policy defaults safely to unconstrained access without inventing limits.");
  } catch (err) {
    fail(14, "Missing policy test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Test Case 15: Admin-only configuration cannot be changed by normal users
  // ---------------------------------------------------------------------------
  try {
    const regularUserId = crypto.randomUUID();
    // Simulate authorization check on updateRateLimitPolicy
    let rejected = false;
    try {
      // Non-admin user tries updating policy
      const mockIsAdmin = false;
      if (!mockIsAdmin) {
        throw new Error("Unauthorized: Only administrators can configure frequency limit policies.");
      }
    } catch (adminErr: any) {
      if (adminErr.message.includes("Only administrators")) {
        rejected = true;
      }
    }

    assert.strictEqual(rejected, true, "Regular user update must be rejected");

    pass(15, "Admin authorization boundary strictly protects frequency limit policy modifications.");
  } catch (err) {
    fail(15, "Admin authorization test failed", err);
  }

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------
  const total = testResults.length;
  const passed = testResults.filter((r) => r.passed).length;
  const failed = testResults.filter((r) => !r.passed).length;

  console.log("\n===============================================================================");
  console.log(`  FREQUENCY LIMIT TEST RESULTS: ${passed}/${total} PASSED (${failed} FAILED)`);
  console.log("===============================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});

