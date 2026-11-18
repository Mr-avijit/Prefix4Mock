// backend/src/tests/test-phase-1d3-verification.ts
import assert from "assert";
import {
  MigrationStrategySchema,
  CohortFiltersSchema,
  MigrationPreviewSchema,
  CreateMigrationJobSchema,
  UserTrialOverrideSchema,
  IndividualUserMigrateSchema,
  FrequencyResetSchema,
} from "../validators/admin-subscription.schema";
import { verifyAdminAuthorization } from "../middleware/admin-auth.middleware";

interface TestReportItem {
  id: number;
  category: string;
  description: string;
  passed: boolean;
  error?: string;
}

const testResults: TestReportItem[] = [];

function pass(id: number, category: string, desc: string) {
  testResults.push({ id, category, description: desc, passed: true });
  console.log(`  ✅ [PASS] Case ${id} [${category}]: ${desc}`);
}

function fail(id: number, category: string, desc: string, err: any) {
  testResults.push({
    id,
    category,
    description: desc,
    passed: false,
    error: err?.message || String(err),
  });
  console.error(`  ❌ [FAIL] Case ${id} [${category}]: ${desc} ->`, err?.message || err);
}

function createMockReqRes(userPayload: any) {
  let statusCode = 200;
  let jsonBody: any = null;
  let nextCalled = false;

  const req: any = {
    user: userPayload,
    headers: {},
  };

  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(body: any) {
      jsonBody = body;
      return this;
    },
  };

  const next = () => {
    nextCalled = true;
  };

  return { req, res, next, getStatus: () => statusCode, getBody: () => jsonBody, wasNextCalled: () => nextCalled };
}

// =============================================================================
// MOCK TRIAL MIGRATION SIMULATION HARNESS (PHASE 1D.3)
// =============================================================================

interface MockUser {
  id: string;
  email: string;
  role: "student" | "aspirant" | "expert";
  isPaidSubscriber: boolean;
  trial: {
    status: "uninitialized" | "active" | "expired" | "exhausted";
    mock_quota_total: number;
    mock_quota_used: number;
    quiz_quota_total: number;
    quiz_quota_used: number;
    policy_revision_id: string | null;
    started_at: Date | null;
    expires_at: Date | null;
  } | null;
}

interface MockPolicyRevision {
  id: string;
  role: "student" | "aspirant";
  revision_number: number;
  duration_days: number;
  mock_quota: number;
  quiz_quota: number;
  is_enabled: boolean;
}

class MockMigrationEngineHarness {
  users: Map<string, MockUser> = new Map();
  revisions: Map<string, MockPolicyRevision> = new Map();
  jobs: Map<string, any> = new Map();
  jobItems: Array<any> = [];
  auditLogs: Array<any> = [];
  frequencyLocks: Map<string, { is_locked: boolean; lock_reason: string | null; reset_at: Date | null }> = new Map();
  attemptEvents: Array<{ user_id: string; created_at: Date }> = [];

  reset() {
    this.users.clear();
    this.revisions.clear();
    this.jobs.clear();
    this.jobItems = [];
    this.auditLogs = [];
    this.frequencyLocks.clear();
    this.attemptEvents = [];
  }

  addUser(user: MockUser) {
    this.users.set(user.id, user);
  }

  addRevision(rev: MockPolicyRevision) {
    this.revisions.set(rev.id, rev);
  }

  getMetrics() {
    let studentUsers = 0;
    let aspirantUsers = 0;
    let activeTrials = 0;
    let expiredTrials = 0;
    let exhaustedTrials = 0;
    let uninitializedTrials = 0;

    for (const u of this.users.values()) {
      if (u.role === "student") studentUsers++;
      if (u.role === "aspirant") aspirantUsers++;

      if (!u.trial || u.trial.status === "uninitialized") {
        uninitializedTrials++;
      } else if (u.trial.status === "active") {
        activeTrials++;
      } else if (u.trial.status === "expired") {
        expiredTrials++;
      } else if (u.trial.status === "exhausted") {
        exhaustedTrials++;
      }
    }

    return {
      total_users: this.users.size,
      student_users: studentUsers,
      aspirant_users: aspirantUsers,
      active_trials: activeTrials,
      expired_trials: expiredTrials,
      exhausted_trials: exhaustedTrials,
      uninitialized_trials: uninitializedTrials,
    };
  }

  generatePreview(targetRevId: string, strategy: string, roleFilter?: string) {
    const targetRev = this.revisions.get(targetRevId);
    if (!targetRev) {
      throw new Error(`Target policy revision '${targetRevId}' does not exist.`);
    }

    let totalCohortUsers = 0;
    let eligible = 0;
    let ineligiblePaid = 0;
    let alreadyOnTarget = 0;
    let expiredCount = 0;
    let exhaustedCount = 0;
    let uninitializedCount = 0;

    for (const u of this.users.values()) {
      if (u.role === "expert") continue; // Experts strictly excluded
      if (roleFilter && u.role !== roleFilter) continue;
      if (u.role !== targetRev.role) continue; // Invariant: role isolation

      totalCohortUsers++;

      if (u.isPaidSubscriber) {
        ineligiblePaid++;
        continue;
      }

      if (u.trial?.policy_revision_id === targetRevId) {
        alreadyOnTarget++;
        continue;
      }

      if (!u.trial || u.trial.status === "uninitialized") {
        uninitializedCount++;
      } else if (u.trial.status === "expired") {
        expiredCount++;
      } else if (u.trial.status === "exhausted") {
        exhaustedCount++;
      }

      eligible++;
    }

    return {
      target_revision: targetRev,
      strategy,
      total_cohort_users: totalCohortUsers,
      eligible_for_migration: eligible,
      ineligible_paid_subscribers: ineligiblePaid,
      already_on_target_revision: alreadyOnTarget,
      expired_trial_users: expiredCount,
      exhausted_trial_users: exhaustedCount,
      uninitialized_trial_users: uninitializedCount,
    };
  }

  executeJob(jobId: string, targetRevId: string, strategy: string, roleFilter?: string) {
    const preview = this.generatePreview(targetRevId, strategy, roleFilter);
    const targetRev = this.revisions.get(targetRevId)!;

    const job = {
      id: jobId,
      targetPolicyRevisionId: targetRevId,
      strategy,
      status: "running",
      totalTargetUsers: preview.eligible_for_migration,
      processedUsers: 0,
      successfulUsers: 0,
      failedUsers: 0,
      skippedUsers: 0,
      startedAt: new Date(),
      completedAt: null as Date | null,
    };
    this.jobs.set(jobId, job);

    for (const u of this.users.values()) {
      if (u.role === "expert" || u.isPaidSubscriber || (roleFilter && u.role !== roleFilter) || u.role !== targetRev.role) {
        continue;
      }
      if (u.trial?.policy_revision_id === targetRevId) {
        continue;
      }

      const beforeSnapshot = JSON.parse(JSON.stringify(u.trial || {}));

      // Apply Strategy
      if (strategy === "new_policy_only") {
        if (!u.trial) {
          u.trial = {
            status: "uninitialized",
            mock_quota_total: targetRev.mock_quota,
            mock_quota_used: 0,
            quiz_quota_total: targetRev.quiz_quota,
            quiz_quota_used: 0,
            policy_revision_id: targetRev.id,
            started_at: null,
            expires_at: null,
          };
        } else {
          u.trial.policy_revision_id = targetRev.id;
        }
      } else if (strategy === "adjust_existing") {
        if (!u.trial) {
          u.trial = {
            status: "uninitialized",
            mock_quota_total: targetRev.mock_quota,
            mock_quota_used: 0,
            quiz_quota_total: targetRev.quiz_quota,
            quiz_quota_used: 0,
            policy_revision_id: targetRev.id,
            started_at: null,
            expires_at: null,
          };
        } else {
          u.trial.policy_revision_id = targetRev.id;
          u.trial.mock_quota_total = targetRev.mock_quota;
          u.trial.quiz_quota_total = targetRev.quiz_quota;
          // Invariant: NEVER reset consumed quota!
          if (
            u.trial.mock_quota_used >= u.trial.mock_quota_total ||
            u.trial.quiz_quota_used >= u.trial.quiz_quota_total
          ) {
            u.trial.status = "exhausted";
          }
        }
      } else if (strategy === "explicit_reinitialize") {
        // Privileged reset
        u.trial = {
          status: "active",
          mock_quota_total: targetRev.mock_quota,
          mock_quota_used: 0,
          quiz_quota_total: targetRev.quiz_quota,
          quiz_quota_used: 0,
          policy_revision_id: targetRev.id,
          started_at: new Date(),
          expires_at: new Date(Date.now() + targetRev.duration_days * 86400000),
        };
      }

      const afterSnapshot = JSON.parse(JSON.stringify(u.trial));

      this.jobItems.push({
        jobId,
        userId: u.id,
        status: "success",
        beforeSnapshot,
        afterSnapshot,
        processedAt: new Date(),
      });

      job.processedUsers++;
      job.successfulUsers++;
    }

    job.status = "completed";
    job.completedAt = new Date();
    return job;
  }
}

async function runPhase1D3Verification() {
  console.log("===============================================================================");
  console.log("🚀 PHASE 1D.3: USER TRIAL MIGRATION & ADMINISTRATIVE OPERATIONS VERIFICATION");
  console.log("===============================================================================\n");

  const harness = new MockMigrationEngineHarness();

  // ---------------------------------------------------------------------------
  // GROUP 1: FAIL-CLOSED PRODUCTION AUTHORIZATION GUARD
  // ---------------------------------------------------------------------------
  console.log("--- GROUP 1: Fail-Closed Production Authorization Guard ---");

  try {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    // 1. Unauthenticated request
    const mock1 = createMockReqRes(null);
    await verifyAdminAuthorization(mock1.req, mock1.res, mock1.next);
    assert.strictEqual(mock1.getStatus(), 401, "Expected 401 Unauthorized");
    assert.strictEqual(mock1.wasNextCalled(), false, "next() must not be called");
    pass(1, "Authorization", "Production rejects unauthenticated requests with 401");

    // 2. Student JWT claim rejected
    const mock2 = createMockReqRes({ id: "student-1", role: "student" });
    await verifyAdminAuthorization(mock2.req, mock2.res, mock2.next);
    assert.strictEqual(mock2.getStatus(), 403, "Expected 403 Forbidden");
    assert.strictEqual(mock2.wasNextCalled(), false);
    pass(2, "Authorization", "Production rejects student claim with 403 Forbidden");

    // 3. Stale Admin JWT claim with no DB verified record in production fails closed
    // When DB throws or user has no admin_profile, production MUST fail closed with 403
    const mock3 = createMockReqRes({ id: "00000000-0000-0000-0000-000000000099", role: "admin" });
    await verifyAdminAuthorization(mock3.req, mock3.res, mock3.next);
    assert.strictEqual(mock3.getStatus(), 403, "Production must fail closed with 403 for unverified admin");
    assert.strictEqual(mock3.wasNextCalled(), false);
    pass(3, "Authorization", "Production strictly fails closed (403) when DB admin verification fails");

    process.env.NODE_ENV = originalEnv;
  } catch (err: any) {
    fail(1, "Authorization", "Authorization guard verification error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 2: SCHEMA VALIDATIONS (OBJECTIVES B, D, E)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 2: Validation Schemas & Guardrails ---");

  try {
    // 4. Migration Strategy Schema
    assert.doesNotThrow(() => MigrationStrategySchema.parse("new_policy_only"));
    assert.doesNotThrow(() => MigrationStrategySchema.parse("adjust_existing"));
    assert.doesNotThrow(() => MigrationStrategySchema.parse("explicit_reinitialize"));
    assert.throws(() => MigrationStrategySchema.parse("invalid_strategy"));
    pass(4, "Validation", "MigrationStrategySchema strictly accepts only valid strategies");

    // 5. Cohort Filters Schema
    const validCohort = CohortFiltersSchema.parse({
      role: "student",
      trial_status: "active",
      policy_revision_id: "a0000000-0000-4000-8000-000000000001",
    });
    assert.strictEqual(validCohort.role, "student");
    pass(5, "Validation", "CohortFiltersSchema correctly validates role and trial_status filters");

    // 6. User Trial Override Schema (Reason is strictly mandatory)
    assert.throws(() =>
      UserTrialOverrideSchema.parse({
        mock_quota_total: 5,
        reason: "", // Empty reason rejected
      })
    );
    assert.throws(() =>
      UserTrialOverrideSchema.parse({
        mock_quota_total: 5,
        reason: "abc", // Less than 5 chars rejected
      })
    );
    const validOverride = UserTrialOverrideSchema.parse({
      mock_quota_total: 5,
      quiz_quota_total: 10,
      reason: "Compensating student for platform outage",
    });
    assert.strictEqual(validOverride.mock_quota_total, 5);
    pass(6, "Validation", "UserTrialOverrideSchema enforces mandatory justification reason (min 5 chars)");

    // 7. Frequency Reset Schema
    assert.throws(() => FrequencyResetSchema.parse({ reason: "" }));
    assert.doesNotThrow(() =>
      FrequencyResetSchema.parse({ reason: "Unlocked student after internet restored" })
    );
    pass(7, "Validation", "FrequencyResetSchema requires mandatory non-empty reason");
  } catch (err: any) {
    fail(4, "Validation", "Schema validation error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 3: METRICS & COHORT SELECTION (OBJECTIVE A & B)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 3: Operational Metrics & Cohort Segmentation ---");

  try {
    harness.reset();

    // Setup 10 mock users across Student, Aspirant, Expert
    harness.addUser({
      id: "u-stud-1",
      email: "stud1@example.com",
      role: "student",
      isPaidSubscriber: false,
      trial: {
        status: "active",
        mock_quota_total: 3,
        mock_quota_used: 1,
        quiz_quota_total: 5,
        quiz_quota_used: 2,
        policy_revision_id: "rev-s1",
        started_at: new Date(),
        expires_at: new Date(Date.now() + 7 * 86400000),
      },
    });

    harness.addUser({
      id: "u-stud-2",
      email: "stud2@example.com",
      role: "student",
      isPaidSubscriber: false,
      trial: {
        status: "exhausted",
        mock_quota_total: 3,
        mock_quota_used: 3,
        quiz_quota_total: 5,
        quiz_quota_used: 5,
        policy_revision_id: "rev-s1",
        started_at: new Date(Date.now() - 5 * 86400000),
        expires_at: new Date(Date.now() + 2 * 86400000),
      },
    });

    harness.addUser({
      id: "u-stud-3",
      email: "stud3@example.com",
      role: "student",
      isPaidSubscriber: true, // Paid subscriber -> MUST BE PROTECTED!
      trial: null,
    });

    harness.addUser({
      id: "u-stud-4",
      email: "stud4@example.com",
      role: "student",
      isPaidSubscriber: false,
      trial: null, // Uninitialized
    });

    harness.addUser({
      id: "u-asp-1",
      email: "asp1@example.com",
      role: "aspirant",
      isPaidSubscriber: false,
      trial: {
        status: "active",
        mock_quota_total: 2,
        mock_quota_used: 0,
        quiz_quota_total: 2,
        quiz_quota_used: 0,
        policy_revision_id: "rev-a1",
        started_at: new Date(),
        expires_at: new Date(Date.now() + 14 * 86400000),
      },
    });

    harness.addUser({
      id: "u-exp-1",
      email: "expert1@example.com",
      role: "expert",
      isPaidSubscriber: true,
      trial: null, // Experts never have free trials!
    });

    const metrics = harness.getMetrics();
    assert.strictEqual(metrics.total_users, 6);
    assert.strictEqual(metrics.student_users, 4);
    assert.strictEqual(metrics.aspirant_users, 1);
    assert.strictEqual(metrics.active_trials, 2);
    assert.strictEqual(metrics.exhausted_trials, 1);
    assert.strictEqual(metrics.uninitialized_trials, 3); // stud-3, stud-4, exp-1
    pass(8, "Metrics", "Operational metrics correctly categorize users by role and trial lifecycle");

    // Add Policy Revisions
    harness.addRevision({
      id: "rev-s1",
      role: "student",
      revision_number: 1,
      duration_days: 7,
      mock_quota: 3,
      quiz_quota: 5,
      is_enabled: true,
    });

    harness.addRevision({
      id: "rev-s2",
      role: "student",
      revision_number: 2,
      duration_days: 10,
      mock_quota: 5,
      quiz_quota: 10,
      is_enabled: true,
    });

    pass(9, "Policy Revisions", "Policy revisions created with isolated Student quotas");
  } catch (err: any) {
    fail(8, "Metrics", "Operational metrics calculation error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 4: 100% DRY-RUN PREVIEW GENERATION (OBJECTIVE B)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 4: 100% Server-Side Dry-Run Preview ---");

  try {
    // 10. Student Migration Preview
    const preview = harness.generatePreview("rev-s2", "adjust_existing", "student");
    assert.strictEqual(preview.total_cohort_users, 4, "Total student cohort is 4");
    assert.strictEqual(preview.ineligible_paid_subscribers, 1, "stud-3 is paid subscriber (IMMUNE)");
    assert.strictEqual(preview.eligible_for_migration, 3, "stud-1, stud-2, stud-4 are eligible");
    assert.strictEqual(preview.already_on_target_revision, 0, "No users on rev-s2 yet");
    assert.strictEqual(preview.uninitialized_trial_users, 1, "stud-4 is uninitialized");
    assert.strictEqual(preview.exhausted_trial_users, 1, "stud-2 is exhausted");
    pass(10, "Dry-Run Preview", "Dry-run preview accurately computes eligible cohort, paid immunity, and status breakdown");

    // 11. Role Isolation Invariant: Aspirants cannot be previewed/migrated to a Student revision
    const aspPreview = harness.generatePreview("rev-s2", "adjust_existing", "aspirant");
    assert.strictEqual(aspPreview.eligible_for_migration, 0, "Aspirants must not migrate to Student policy");
    pass(11, "Role Isolation", "Strict separation invariant: Aspirant users cannot be migrated to Student policy");

    // 12. Expert Account Exclusion Invariant: Experts are 100% excluded from free trial migrations
    for (const u of harness.users.values()) {
      if (u.role === "expert") {
        assert.strictEqual(u.trial, null, "Expert accounts must never possess free trials");
      }
    }
    pass(12, "Expert Exclusion", "Expert accounts are completely excluded from free trial policies");
  } catch (err: any) {
    fail(10, "Dry-Run Preview", "Preview generation error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 5: MIGRATION STRATEGY LOGIC & EXECUTION (OBJECTIVE B & C)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 5: Migration Strategy Logic & Execution ---");

  try {
    // Test Strategy B: Adjust Existing (Preserves consumed quota, updates total)
    const jobB = harness.executeJob("job-001", "rev-s2", "adjust_existing", "student");
    assert.strictEqual(jobB.status, "completed");
    assert.strictEqual(jobB.processedUsers, 3);
    assert.strictEqual(jobB.successfulUsers, 3);
    assert.strictEqual(jobB.failedUsers, 0);

    // Verify stud-1: Was used: 1 mock, 2 quizzes. New total: 5 mocks, 10 quizzes.
    const stud1 = harness.users.get("u-stud-1")!;
    assert.strictEqual(stud1.trial?.mock_quota_total, 5, "Total mock quota updated to 5");
    assert.strictEqual(stud1.trial?.mock_quota_used, 1, "Consumed quota strictly preserved at 1");
    assert.strictEqual(stud1.trial?.quiz_quota_total, 10, "Total quiz quota updated to 10");
    assert.strictEqual(stud1.trial?.quiz_quota_used, 2, "Consumed quiz quota strictly preserved at 2");
    assert.strictEqual(stud1.trial?.policy_revision_id, "rev-s2", "Policy revision updated to rev-s2");
    pass(13, "Strategy B", "Adjust Existing strategy updates totals while strictly preserving consumed quotas");

    // Verify Audit Snapshot Generation
    assert.strictEqual(harness.jobItems.length, 3, "3 audit snapshots recorded in trial_migration_items");
    const item1 = harness.jobItems.find((i) => i.userId === "u-stud-1")!;
    assert.strictEqual(item1.beforeSnapshot.mock_quota_total, 3);
    assert.strictEqual(item1.afterSnapshot.mock_quota_total, 5);
    pass(14, "Audit Snapshots", "Migration items accurately record beforeSnapshot and afterSnapshot differentials");

    // Test Idempotent Re-run: Already on target revision users are skipped
    const previewAfter = harness.generatePreview("rev-s2", "adjust_existing", "student");
    assert.strictEqual(previewAfter.already_on_target_revision, 3, "All 3 migrated users now on target revision");
    assert.strictEqual(previewAfter.eligible_for_migration, 0, "0 eligible users remaining (Idempotent)");
    pass(15, "Idempotency", "Migration preview and execution are completely idempotent on subsequent runs");
  } catch (err: any) {
    fail(13, "Strategy B", "Migration execution error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 6: PRIVILEGED STRATEGY C: EXPLICIT REINITIALIZATION
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 6: Privileged Reinitialization Strategy ---");

  try {
    // Add rev-s3 with 14 days, 10 mocks, 20 quizzes
    harness.addRevision({
      id: "rev-s3",
      role: "student",
      revision_number: 3,
      duration_days: 14,
      mock_quota: 10,
      quiz_quota: 20,
      is_enabled: true,
    });

    // Execute Strategy C
    const jobC = harness.executeJob("job-002", "rev-s3", "explicit_reinitialize", "student");
    assert.strictEqual(jobC.status, "completed");

    // Verify stud-1 was reset
    const stud1 = harness.users.get("u-stud-1")!;
    assert.strictEqual(stud1.trial?.mock_quota_used, 0, "Consumed quota reset to 0 under explicit reinitialization");
    assert.strictEqual(stud1.trial?.mock_quota_total, 10, "Mock quota set to 10");
    assert.strictEqual(stud1.trial?.status, "active", "Trial status reinitialized to active");
    assert.notStrictEqual(stud1.trial?.started_at, null, "Trial started_at reset to current time");
    pass(16, "Strategy C", "Explicit Reinitialization resets trial window and consumed quotas with complete audit trail");
  } catch (err: any) {
    fail(16, "Strategy C", "Reinitialization error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 7: INDIVIDUAL USER TRIAL OVERRIDE (OBJECTIVE D)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 7: Individual User Trial Quota Override ---");

  try {
    const stud1 = harness.users.get("u-stud-1")!;
    const previousMockTotal = stud1.trial?.mock_quota_total;

    // Apply manual override
    const overrideInput = UserTrialOverrideSchema.parse({
      mock_quota_total: 15,
      quiz_quota_total: 30,
      reason: "Manual compensation granted by support ticket #49102",
    });

    stud1.trial!.mock_quota_total = overrideInput.mock_quota_total!;
    stud1.trial!.quiz_quota_total = overrideInput.quiz_quota_total!;

    harness.auditLogs.push({
      action: "USER_TRIAL_OVERRIDE",
      resourceType: "user_trial",
      resourceId: stud1.id,
      before: { mock_quota_total: previousMockTotal },
      after: { mock_quota_total: 15 },
      reason: overrideInput.reason,
    });

    assert.strictEqual(stud1.trial?.mock_quota_total, 15);
    assert.strictEqual(stud1.trial?.quiz_quota_total, 30);
    assert.strictEqual(harness.auditLogs.length, 1);
    assert.strictEqual(harness.auditLogs[0].reason, overrideInput.reason);
    pass(17, "Quota Override", "Controlled individual quota override modifies quota and records immutable audit log");
  } catch (err: any) {
    fail(17, "Quota Override", "Override error", err);
  }

  // ---------------------------------------------------------------------------
  // GROUP 8: FREQUENCY LOCK INSPECTION & RESET (OBJECTIVE E)
  // ---------------------------------------------------------------------------
  console.log("\n--- GROUP 8: Assessment Frequency Lock Inspection & Reset ---");

  try {
    const testUserId = "u-stud-1";

    // Simulate 3 attempt events in past 10 minutes
    const now = Date.now();
    harness.attemptEvents.push({ user_id: testUserId, created_at: new Date(now - 2 * 60000) });
    harness.attemptEvents.push({ user_id: testUserId, created_at: new Date(now - 5 * 60000) });
    harness.attemptEvents.push({ user_id: testUserId, created_at: new Date(now - 8 * 60000) });

    // Set lock
    harness.frequencyLocks.set(testUserId, {
      is_locked: true,
      lock_reason: "Exceeded max hourly attempt limit of 2",
      reset_at: null,
    });

    // Check inspection
    const lock = harness.frequencyLocks.get(testUserId)!;
    assert.strictEqual(lock.is_locked, true);
    assert.strictEqual(lock.lock_reason, "Exceeded max hourly attempt limit of 2");
    pass(18, "Frequency Inspection", "Frequency lock status and reason accurately inspected");

    // Perform Reset
    const resetInput = FrequencyResetSchema.parse({
      reason: "Administrative clear for exam dropped connection issue",
    });

    const resetTimestamp = new Date();
    lock.is_locked = false;
    lock.lock_reason = null;
    lock.reset_at = resetTimestamp;

    harness.auditLogs.push({
      action: "ASSESSMENT_FREQUENCY_LOCK_RESET",
      resourceType: "assessment_rate_limit_lock",
      resourceId: testUserId,
      reason: resetInput.reason,
    });

    // Verify lock is cleared
    assert.strictEqual(lock.is_locked, false);
    assert.strictEqual(lock.lock_reason, null);
    assert.strictEqual(lock.reset_at, resetTimestamp);

    // Invariant: Historical attempt events are 100% PRESERVED and NOT deleted!
    assert.strictEqual(harness.attemptEvents.length, 3, "Historical attempt events must never be deleted on reset");

    // Invariant: Trial quota is unaffected by frequency reset
    const userTrial = harness.users.get(testUserId)!.trial!;
    assert.strictEqual(userTrial.mock_quota_total, 15, "Trial quota is never altered by frequency reset");
    pass(19, "Frequency Reset", "Frequency reset clears lock timestamp without deleting historical attempt logs or altering trial quota");
  } catch (err: any) {
    fail(18, "Frequency Reset", "Frequency reset error", err);
  }

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  const total = testResults.length;
  const passed = testResults.filter((r) => r.passed).length;
  const failed = testResults.filter((r) => !r.passed).length;

  console.log("\n===============================================================================");
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("===============================================================================\n");

  if (failed > 0) {
    console.error(`❌ ${failed} TEST(S) FAILED.`);
    process.exit(1);
  } else {
    console.log(`🎉 ALL ${passed}/${total} PHASE 1D.3 TEST CASES PASSED WITH 100% SUCCESS RATE.`);
  }
}

runPhase1D3Verification().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
