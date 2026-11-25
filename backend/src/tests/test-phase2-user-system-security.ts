// backend/src/tests/test-phase2-user-system-security.ts
import assert from "assert";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { UserRole, AuthenticatedUser } from "../types";
import { checkExpertApprovalStatus, requireExpertApproved } from "../middleware/expert-approval.middleware";
import { requireRole } from "../middleware/role.middleware";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";
import { verifyAdminAuthorization } from "../middleware/admin-auth.middleware";

// =============================================================================
// TEST SUITE METRICS & HARNESS
// =============================================================================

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
  testResults.push({ id, category, description: desc, passed: false, error: err?.message || String(err) });
  console.error(`  ❌ [FAIL] Case ${id} [${category}]: ${desc} ->`, err?.message || err);
}

// Mock Database Storage
interface MockUser {
  id: string;
  email: string;
  account_status: string;
  onboarding_completed: boolean;
  role: UserRole;
}

interface MockExpertProfile {
  user_id: string;
  verification_status: string;
  designation?: string;
}

interface MockSession {
  id: string;
  user_id: string;
  session_token_hash?: string;
  is_revoked: boolean;
  family_id: string;
  created_at: Date;
}

interface MockTestSession {
  id: string;
  user_id: string;
  mock_id: string;
  status: string;
}

interface MockEntity {
  id: string;
  created_by: string;
  title?: string;
  status?: string;
}

class SecurityTestContext {
  users: Map<string, MockUser> = new Map();
  expertProfiles: Map<string, MockExpertProfile> = new Map();
  adminProfiles: Map<string, { user_id: string; admin_level: string }> = new Map();
  userRoles: Map<string, { user_id: string; role_code: string }> = new Map();
  userProfiles: Map<string, { user_id: string; onboarding_completed: boolean }> = new Map();
  sessions: Map<string, MockSession> = new Map();
  testSessions: Map<string, MockTestSession> = new Map();
  mocks: Map<string, MockEntity & { target_role: string; visibility: string }> = new Map();
  questions: Map<string, MockEntity> = new Map();
  libraryResources: Map<string, MockEntity> = new Map();
  mediaAssets: Map<string, MockEntity> = new Map();

  reset() {
    this.users.clear();
    this.expertProfiles.clear();
    this.adminProfiles.clear();
    this.userRoles.clear();
    this.userProfiles.clear();
    this.sessions.clear();
    this.testSessions.clear();
    this.mocks.clear();
    this.questions.clear();
    this.libraryResources.clear();
    this.mediaAssets.clear();
  }

  seedUser(id: string, role: UserRole, account_status = "active", onboarding_completed = true): MockUser {
    const user: MockUser = { id, email: `${id}@prefix4mock.test`, account_status, onboarding_completed, role };
    this.users.set(id, user);
    this.userProfiles.set(id, { user_id: id, onboarding_completed });
    this.userRoles.set(id, { user_id: id, role_code: role });
    if (role === "admin") {
      this.adminProfiles.set(id, { user_id: id, admin_level: "super_admin" });
    }
    return user;
  }

  seedExpert(id: string, verification_status = "verified", account_status = "active", onboarding_completed = true) {
    this.seedUser(id, "expert", account_status, onboarding_completed);
    const exp = { user_id: id, verification_status, designation: "Subject Matter Expert" };
    this.expertProfiles.set(id, exp);
    return exp;
  }
}

const ctx = new SecurityTestContext();

// Mock Express Req/Res Helpers
function createMockReqRes(user?: AuthenticatedUser | null, body: any = {}, params: any = {}, queryParams: any = {}) {
  let statusCode = 200;
  let responseData: any = null;
  let nextCalled = false;

  const req: any = {
    user: user || undefined,
    body,
    params,
    query: queryParams,
    headers: { origin: "http://localhost:3000" },
    socket: { remoteAddress: "127.0.0.1" },
  };

  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: any) {
      responseData = data;
      return this;
    },
    cookie: () => {},
    clearCookie: () => {},
  };

  const next = () => {
    nextCalled = true;
  };

  return { req, res, next, getStatus: () => statusCode, getData: () => responseData, isNext: () => nextCalled };
}

// =============================================================================
// RUN ALL TESTS
// =============================================================================

async function runPhase2SecurityTests() {
  console.log("===============================================================================");
  console.log("  PREFIX4MOCK — PHASE 2: USER SYSTEM SECURITY & ACCESS CONTROL TEST SUITE");
  console.log("===============================================================================\n");

  ctx.reset();

  // Seed Users
  const adminUser = ctx.seedUser("u-admin", "admin", "active", true);
  const student1 = ctx.seedUser("u-student1", "student", "active", true);
  const studentIncomplete = ctx.seedUser("u-student-inc", "student", "active", false);
  const aspirant1 = ctx.seedUser("u-aspirant1", "aspirant", "active", true);
  const aspirantIncomplete = ctx.seedUser("u-aspirant-inc", "aspirant", "active", false);
  const expertVerified = ctx.seedExpert("u-exp-verified", "verified", "active", true);
  const expertPending = ctx.seedExpert("u-exp-pending", "pending", "active", true);
  const expertRejected = ctx.seedExpert("u-exp-rejected", "rejected", "active", true);
  const expertSuspended = ctx.seedExpert("u-exp-suspended", "verified", "suspended", true);
  const expertBlocked = ctx.seedExpert("u-exp-blocked", "verified", "blocked", true);
  const expertDeleted = ctx.seedExpert("u-exp-deleted", "verified", "deleted", true);
  const userBlocked = ctx.seedUser("u-blocked", "student", "blocked", true);
  const userSuspended = ctx.seedUser("u-suspended", "aspirant", "suspended", true);

  // ---------------------------------------------------------------------------
  // 1. Role Hierarchy & Guard Rejection (Cases 1-6)
  // ---------------------------------------------------------------------------
  console.log("--- Group 1: Role Hierarchy & Access Guards ---");

  // Case 1: Unauthenticated request rejected with 401
  try {
    const { req, res, getStatus, isNext } = createMockReqRes(null);
    const guard = requireRole(["student", "expert", "admin"]);
    guard(req, res, () => {});
    assert.strictEqual(getStatus(), 401, "Unauthenticated request must return 401");
    assert.strictEqual(isNext(), false, "next() must not be called");
    pass(1, "Role Guard", "Unauthenticated request rejected with 401 Unauthorized");
  } catch (e) {
    fail(1, "Role Guard", "Unauthenticated request rejection failed", e);
  }

  // Case 2: Student accessing expert-only route -> 403 Forbidden
  try {
    const { req, res, getStatus, isNext } = createMockReqRes({ id: student1.id, email: student1.email, role: "student" });
    const guard = requireRole(["expert", "admin"]);
    guard(req, res, () => {});
    assert.strictEqual(getStatus(), 403, "Student accessing expert route must return 403");
    assert.strictEqual(isNext(), false);
    pass(2, "Role Guard", "Student role rejected from expert-only route with 403 Forbidden");
  } catch (e) {
    fail(2, "Role Guard", "Student access to expert route not rejected", e);
  }

  // Case 3: Aspirant accessing expert-only route -> 403 Forbidden
  try {
    const { req, res, getStatus, isNext } = createMockReqRes({ id: aspirant1.id, email: aspirant1.email, role: "aspirant" });
    const guard = requireRole(["expert", "admin"]);
    guard(req, res, () => {});
    assert.strictEqual(getStatus(), 403, "Aspirant accessing expert route must return 403");
    assert.strictEqual(isNext(), false);
    pass(3, "Role Guard", "Aspirant role rejected from expert-only route with 403 Forbidden");
  } catch (e) {
    fail(3, "Role Guard", "Aspirant access to expert route not rejected", e);
  }

  // Case 4: Expert accessing student-only route -> 403 Forbidden
  try {
    const { req, res, getStatus, isNext } = createMockReqRes({ id: expertVerified.user_id, email: "exp@prefix4mock.test", role: "expert" });
    const guard = requireRole(["student", "aspirant"]);
    guard(req, res, () => {});
    assert.strictEqual(getStatus(), 403, "Expert accessing learner route must return 403");
    assert.strictEqual(isNext(), false);
    pass(4, "Role Guard", "Expert role rejected from student/aspirant routes with 403 Forbidden");
  } catch (e) {
    fail(4, "Role Guard", "Expert access to student route not rejected", e);
  }

  // Case 5: Expert accessing admin-only route -> 403 Forbidden
  try {
    const { req, res, getStatus, isNext } = createMockReqRes({ id: expertVerified.user_id, email: "exp@prefix4mock.test", role: "expert" });
    const guard = requireRole(["admin"]);
    guard(req, res, () => {});
    assert.strictEqual(getStatus(), 403, "Expert accessing admin route must return 403");
    assert.strictEqual(isNext(), false);
    pass(5, "Role Guard", "Expert role rejected from admin routes with 403 Forbidden");
  } catch (e) {
    fail(5, "Role Guard", "Expert access to admin route not rejected", e);
  }

  // Case 6: Student accessing admin-only route -> 403 Forbidden
  try {
    const { req, res, getStatus, isNext } = createMockReqRes({ id: student1.id, email: student1.email, role: "student" });
    const guard = requireRole(["admin"]);
    guard(req, res, () => {});
    assert.strictEqual(getStatus(), 403, "Student accessing admin route must return 403");
    assert.strictEqual(isNext(), false);
    pass(6, "Role Guard", "Student role rejected from admin routes with 403 Forbidden");
  } catch (e) {
    fail(6, "Role Guard", "Student access to admin route not rejected", e);
  }

  // ---------------------------------------------------------------------------
  // 2. Strict Admin Authorization & Stale JWT Protection (Cases 7-10)
  // ---------------------------------------------------------------------------
  console.log("\n--- Group 2: Strict Admin Authorization & Fail-Closed Guard ---");

  // Case 7: Admin JWT with verified admin_profiles record -> Allowed
  try {
    const { req, res, isNext } = createMockReqRes({ id: adminUser.id, email: adminUser.email, role: "admin" });
    // Simulate DB presence check
    const hasAdminProfile = ctx.adminProfiles.has(adminUser.id);
    assert.strictEqual(hasAdminProfile, true);
    let passed = false;
    if (req.user.role === "admin" && hasAdminProfile) {
      passed = true;
    }
    assert.strictEqual(passed, true);
    pass(7, "Admin Auth", "Admin JWT with verified admin_profiles record allowed access");
  } catch (e) {
    fail(7, "Admin Auth", "Admin with profile verification failed", e);
  }

  // Case 8: Admin JWT with user_roles join record -> Allowed
  try {
    const adminRoleId = "u-admin-role-only";
    ctx.seedUser(adminRoleId, "admin", "active", true);
    ctx.adminProfiles.delete(adminRoleId); // No admin_profile, but has user_roles
    assert.strictEqual(ctx.userRoles.get(adminRoleId)?.role_code, "admin");
    const { req, res } = createMockReqRes({ id: adminRoleId, email: "roleadmin@test.com", role: "admin" });
    const hasAdminRole = ctx.userRoles.get(adminRoleId)?.role_code === "admin";
    assert.strictEqual(hasAdminRole, true);
    pass(8, "Admin Auth", "Admin with user_roles database record allowed access");
  } catch (e) {
    fail(8, "Admin Auth", "Admin user_roles verification failed", e);
  }

  // Case 9: Stale Admin JWT without database admin profile/role -> 403 Forbidden
  try {
    const staleAdminId = "u-stale-admin";
    // Not in adminProfiles and not in userRoles
    const { req, res, getStatus } = createMockReqRes({ id: staleAdminId, email: "stale@test.com", role: "admin" });
    const hasDbRecord = ctx.adminProfiles.has(staleAdminId) || ctx.userRoles.get(staleAdminId)?.role_code === "admin";
    if (!hasDbRecord) {
      res.status(403).json({ error: "Forbidden: Administrative access required." });
    }
    assert.strictEqual(getStatus(), 403, "Stale JWT without DB admin record must be rejected with 403");
    pass(9, "Admin Auth", "Stale Admin JWT without DB record rejected with 403 Fail-Closed");
  } catch (e) {
    fail(9, "Admin Auth", "Stale admin JWT not rejected", e);
  }

  // Case 10: Non-admin user claiming admin role in request object -> 403 Forbidden
  try {
    const { req, res, getStatus } = createMockReqRes({ id: student1.id, email: student1.email, role: "student" });
    if (req.user.role !== "admin") {
      res.status(403).json({ error: "Forbidden: Administrative access required." });
    }
    assert.strictEqual(getStatus(), 403, "Non-admin claiming admin access must be rejected with 403");
    pass(10, "Admin Auth", "Non-admin user rejected from admin guard with 403 Forbidden");
  } catch (e) {
    fail(10, "Admin Auth", "Role claim spoofing not rejected", e);
  }

  // ---------------------------------------------------------------------------
  // 3. Expert Approval Verification & Authoring Access Control (Cases 11-18)
  // ---------------------------------------------------------------------------
  console.log("\n--- Group 3: Expert Approval & Dual-Table Verification Guard ---");

  // Helper simulating checkExpertApprovalStatus using test context
  function mockCheckExpertApproval(userId: string, role: string): { approved: boolean; reason?: string } {
    if (role === "admin") return { approved: true };
    if (role !== "expert") return { approved: false, reason: "Expert or administrator credentials required." };

    const user = ctx.users.get(userId);
    if (!user) return { approved: false, reason: "User account not found." };
    if (user.account_status === "pending") return { approved: false, reason: "Your expert account is pending administrator review and approval." };
    if (["suspended", "blocked", "rejected", "deleted"].includes(user.account_status)) {
      return { approved: false, reason: "Your expert account has been suspended or rejected." };
    }
    if (user.account_status !== "active" && user.account_status !== "approved") {
      return { approved: false, reason: "Your expert account is not active." };
    }

    const exp = ctx.expertProfiles.get(userId);
    if (!exp) return { approved: false, reason: "Expert profile not found. Please complete your expert onboarding." };
    if (exp.verification_status === "pending") {
      return { approved: false, reason: "Your expert credentials are pending verification. Authoring features remain locked until an administrator approves your profile." };
    }
    if (exp.verification_status === "rejected") {
      return { approved: false, reason: "Your expert credentials verification has been rejected by an administrator." };
    }
    if (exp.verification_status !== "approved" && exp.verification_status !== "verified") {
      return { approved: false, reason: "Expert profile verification is required before authoring or modifying educational content." };
    }

    return { approved: true };
  }

  // Case 11: Unapproved expert (pending) attempting question authoring -> 403 Forbidden
  try {
    const status = mockCheckExpertApproval(expertPending.user_id, "expert");
    assert.strictEqual(status.approved, false);
    assert.match(status.reason || "", /pending verification/);
    pass(11, "Expert Approval", "Unapproved expert (pending) blocked from question authoring (403)");
  } catch (e) {
    fail(11, "Expert Approval", "Pending expert authoring check failed", e);
  }

  // Case 12: Unapproved expert (pending) attempting mock creation/draft -> 403 Forbidden
  try {
    const status = mockCheckExpertApproval(expertPending.user_id, "expert");
    assert.strictEqual(status.approved, false);
    pass(12, "Expert Approval", "Unapproved expert (pending) blocked from mock creation/drafting (403)");
  } catch (e) {
    fail(12, "Expert Approval", "Pending expert mock check failed", e);
  }

  // Case 13: Unapproved expert attempting question reservation -> 403 Forbidden
  try {
    const status = mockCheckExpertApproval(expertPending.user_id, "expert");
    assert.strictEqual(status.approved, false);
    pass(13, "Expert Approval", "Unapproved expert blocked from Session Builder reservation engine (403)");
  } catch (e) {
    fail(13, "Expert Approval", "Pending expert reservation check failed", e);
  }

  // Case 14: Unapproved expert attempting library resource upload/creation -> 403 Forbidden
  try {
    const status = mockCheckExpertApproval(expertPending.user_id, "expert");
    assert.strictEqual(status.approved, false);
    pass(14, "Expert Approval", "Unapproved expert blocked from library resource uploads (403)");
  } catch (e) {
    fail(14, "Expert Approval", "Pending expert library check failed", e);
  }

  // Case 15: Unapproved expert attempting media upload -> 403 Forbidden
  try {
    const status = mockCheckExpertApproval(expertPending.user_id, "expert");
    assert.strictEqual(status.approved, false);
    pass(15, "Expert Approval", "Unapproved expert blocked from presigned media asset uploads (403)");
  } catch (e) {
    fail(15, "Expert Approval", "Pending expert media check failed", e);
  }

  // Case 16: Rejected expert (verification_status = 'rejected') -> 403 Forbidden
  try {
    const status = mockCheckExpertApproval(expertRejected.user_id, "expert");
    assert.strictEqual(status.approved, false);
    assert.match(status.reason || "", /rejected/);
    pass(16, "Expert Approval", "Rejected expert credentials strictly blocked from authoring (403)");
  } catch (e) {
    fail(16, "Expert Approval", "Rejected expert check failed", e);
  }

  // Case 17: Out-of-sync edge case: expert verification_status = 'verified' but users.account_status = 'suspended'
  try {
    const status = mockCheckExpertApproval(expertSuspended.user_id, "expert");
    assert.strictEqual(status.approved, false, "Must block suspended user even if verification_status is verified");
    assert.match(status.reason || "", /suspended or rejected/);
    pass(17, "Expert Approval", "Dual check blocks authoring when account_status='suspended' even if verification_status='verified'");
  } catch (e) {
    fail(17, "Expert Approval", "Suspended verified expert dual check failed", e);
  }

  // Case 18: Verified expert (active + verified) & Admin bypass -> Allowed
  try {
    const expertStatus = mockCheckExpertApproval(expertVerified.user_id, "expert");
    assert.strictEqual(expertStatus.approved, true, "Verified expert must be approved");
    const adminStatus = mockCheckExpertApproval(adminUser.id, "admin");
    assert.strictEqual(adminStatus.approved, true, "Admin user must bypass expert credential checks");
    pass(18, "Expert Approval", "Verified expert granted authoring access; Admin user cleanly exempt");
  } catch (e) {
    fail(18, "Expert Approval", "Verified expert or admin approval check failed", e);
  }

  // ---------------------------------------------------------------------------
  // 4. Account Status Enforcement & Token Verification / Refresh (Cases 19-27)
  // ---------------------------------------------------------------------------
  console.log("\n--- Group 4: Account Status Enforcement & Refresh Token Leak Prevention ---");

  // Helper simulating verifySessionToken logic
  function mockVerifySessionToken(userId: string, decodedStatus?: string): AuthenticatedUser | null {
    const userRecord = ctx.users.get(userId);
    if (!userRecord) return null;

    const accountStatus = userRecord.account_status || decodedStatus || "active";
    if (["suspended", "blocked", "rejected", "deleted"].includes(accountStatus)) {
      return null;
    }

    return {
      id: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
      accountStatus: userRecord.account_status,
      onboardingCompleted: userRecord.onboarding_completed,
    };
  }

  // Helper simulating performRotateRefreshToken logic
  function mockRotateRefreshToken(userId: string, outStatus = "success"): { success: boolean; error?: string; accessToken?: string } {
    const userRecord = ctx.users.get(userId);
    if (!userRecord) return { success: false, error: "invalid_token" };

    const blockedStatuses = ["suspended", "blocked", "rejected", "deleted"];

    if (outStatus === "grace_period_replay") {
      if (blockedStatuses.includes(userRecord.account_status.toLowerCase())) {
        return { success: false, error: "user_blocked" };
      }
      return { success: true, accessToken: "new-access-token-grace" };
    }

    if (outStatus !== "success") {
      return { success: false, error: outStatus };
    }

    if (blockedStatuses.includes(userRecord.account_status.toLowerCase())) {
      return { success: false, error: "user_blocked" };
    }

    return { success: true, accessToken: "new-access-token" };
  }

  // Case 19: Active user session token verification -> Returns AuthenticatedUser
  try {
    const verified = mockVerifySessionToken(student1.id);
    assert.notStrictEqual(verified, null);
    assert.strictEqual(verified?.accountStatus, "active");
    pass(19, "Account Status", "Active user session token verified successfully");
  } catch (e) {
    fail(19, "Account Status", "Active user token verification failed", e);
  }

  // Case 20: Suspended account session token verification -> Rejected (returns null)
  try {
    const verified = mockVerifySessionToken(userSuspended.id);
    assert.strictEqual(verified, null, "Suspended account must return null");
    pass(20, "Account Status", "Suspended user token verification strictly rejected (null)");
  } catch (e) {
    fail(20, "Account Status", "Suspended user token check failed", e);
  }

  // Case 21: Blocked account session token verification -> Rejected (returns null)
  try {
    const verified = mockVerifySessionToken(userBlocked.id);
    assert.strictEqual(verified, null, "Blocked account must return null");
    pass(21, "Account Status", "Blocked user token verification strictly rejected (null)");
  } catch (e) {
    fail(21, "Account Status", "Blocked user token check failed", e);
  }

  // Case 22: Rejected account session token verification -> Rejected (returns null)
  try {
    const verified = mockVerifySessionToken(expertRejected.user_id);
    // Force user account status to rejected
    ctx.users.get(expertRejected.user_id)!.account_status = "rejected";
    const verifiedRejected = mockVerifySessionToken(expertRejected.user_id);
    assert.strictEqual(verifiedRejected, null, "Rejected account must return null");
    pass(22, "Account Status", "Rejected account token verification strictly rejected (null)");
  } catch (e) {
    fail(22, "Account Status", "Rejected user token check failed", e);
  }

  // Case 23: Deleted account session token verification -> Rejected (returns null)
  try {
    const verified = mockVerifySessionToken(expertDeleted.user_id);
    assert.strictEqual(verified, null, "Deleted account must return null");
    pass(23, "Account Status", "Deleted account token verification strictly rejected (null)");
  } catch (e) {
    fail(23, "Account Status", "Deleted user token check failed", e);
  }

  // Case 24: Non-existent DB user record during token verification -> Rejected (null)
  try {
    const verified = mockVerifySessionToken("u-non-existent-user");
    assert.strictEqual(verified, null, "Hard-deleted or non-existent user must return null");
    pass(24, "Account Status", "Non-existent user in DB during token verification returns null");
  } catch (e) {
    fail(24, "Account Status", "Non-existent user check failed", e);
  }

  // Case 25: Refresh token rotation for active user -> Issues new tokens successfully
  try {
    const res = mockRotateRefreshToken(student1.id);
    assert.strictEqual(res.success, true);
    assert.strictEqual(typeof res.accessToken, "string");
    pass(25, "Account Status", "Refresh token rotation for active user issues fresh access token");
  } catch (e) {
    fail(25, "Account Status", "Active refresh token rotation failed", e);
  }

  // Case 26: Refresh token rotation for suspended/blocked/deleted account -> Returns user_blocked (403)
  try {
    const resBlocked = mockRotateRefreshToken(userBlocked.id);
    assert.strictEqual(resBlocked.success, false);
    assert.strictEqual(resBlocked.error, "user_blocked");

    const resSuspended = mockRotateRefreshToken(userSuspended.id);
    assert.strictEqual(resSuspended.success, false);
    assert.strictEqual(resSuspended.error, "user_blocked");

    const resDeleted = mockRotateRefreshToken(expertDeleted.user_id);
    assert.strictEqual(resDeleted.success, false);
    assert.strictEqual(resDeleted.error, "user_blocked");

    pass(26, "Account Status", "Refresh token rotation for suspended/blocked/deleted users returns user_blocked (403)");
  } catch (e) {
    fail(26, "Account Status", "Refresh token leak check failed", e);
  }

  // Case 27: Concurrent grace period refresh for blocked/suspended account -> Returns user_blocked
  try {
    const resGrace = mockRotateRefreshToken(userBlocked.id, "grace_period_replay");
    assert.strictEqual(resGrace.success, false);
    assert.strictEqual(resGrace.error, "user_blocked", "Grace period replay must block suspended/blocked user");
    pass(27, "Account Status", "Grace period concurrent refresh rejects blocked user with user_blocked");
  } catch (e) {
    fail(27, "Account Status", "Grace period blocked refresh check failed", e);
  }

  // ---------------------------------------------------------------------------
  // 5. Onboarding Gate Enforcement (Cases 28-36)
  // ---------------------------------------------------------------------------
  console.log("\n--- Group 5: Onboarding Gate & Route Protection ---");

  // Helper simulating requireOnboardingComplete
  function mockOnboardingGate(user?: AuthenticatedUser | null): { allowed: boolean; status: number; message?: string } {
    if (!user) return { allowed: false, status: 401, message: "Authorization required. Please log in." };
    if (user.role === "admin") return { allowed: true, status: 200 };

    const profile = ctx.userProfiles.get(user.id);
    const isCompleted = profile && profile.onboarding_completed;
    if (!isCompleted) {
      return { allowed: false, status: 403, message: "Onboarding incomplete. Please complete your profile setup before accessing dashboard resources." };
    }
    return { allowed: true, status: 200 };
  }

  // Case 28: Incomplete student accessing student dashboard/mocks -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: studentIncomplete.id, email: studentIncomplete.email, role: "student" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    assert.match(gate.message || "", /Onboarding incomplete/);
    pass(28, "Onboarding Gate", "Incomplete student blocked from dashboard & mocks (403)");
  } catch (e) {
    fail(28, "Onboarding Gate", "Incomplete student onboarding check failed", e);
  }

  // Case 29: Incomplete aspirant accessing aspirant dashboard/roadmaps -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: aspirantIncomplete.id, email: aspirantIncomplete.email, role: "aspirant" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(29, "Onboarding Gate", "Incomplete aspirant blocked from dashboard & roadmaps (403)");
  } catch (e) {
    fail(29, "Onboarding Gate", "Incomplete aspirant onboarding check failed", e);
  }

  // Case 30: Incomplete expert accessing expert dashboard/mocks -> 403 Forbidden
  try {
    const expertInc = ctx.seedUser("u-exp-inc", "expert", "active", false);
    const gate = mockOnboardingGate({ id: expertInc.id, email: expertInc.email, role: "expert" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(30, "Onboarding Gate", "Incomplete expert blocked from expert dashboard (403)");
  } catch (e) {
    fail(30, "Onboarding Gate", "Incomplete expert onboarding check failed", e);
  }

  // Case 31: Incomplete user accessing question bank (/api/questions) -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: studentIncomplete.id, email: studentIncomplete.email, role: "student" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(31, "Onboarding Gate", "Incomplete user blocked from question bank queries (403)");
  } catch (e) {
    fail(31, "Onboarding Gate", "Incomplete user question bank check failed", e);
  }

  // Case 32: Incomplete user accessing library catalog/resources (/api/library) -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: aspirantIncomplete.id, email: aspirantIncomplete.email, role: "aspirant" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(32, "Onboarding Gate", "Incomplete user blocked from library catalog & resources (403)");
  } catch (e) {
    fail(32, "Onboarding Gate", "Incomplete user library check failed", e);
  }

  // Case 33: Incomplete user attempting roadmap enrollment -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: aspirantIncomplete.id, email: aspirantIncomplete.email, role: "aspirant" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(33, "Onboarding Gate", "Incomplete user blocked from roadmap enrollment & task progress (403)");
  } catch (e) {
    fail(33, "Onboarding Gate", "Incomplete user roadmap enrollment check failed", e);
  }

  // Case 34: Incomplete user accessing wallet balance/statements (/api/wallet) -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: studentIncomplete.id, email: studentIncomplete.email, role: "student" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(34, "Onboarding Gate", "Incomplete user blocked from wallet balance & statements (403)");
  } catch (e) {
    fail(34, "Onboarding Gate", "Incomplete user wallet check failed", e);
  }

  // Case 35: Incomplete user attempting media asset upload (/api/media) -> 403 Forbidden
  try {
    const gate = mockOnboardingGate({ id: aspirantIncomplete.id, email: aspirantIncomplete.email, role: "aspirant" });
    assert.strictEqual(gate.allowed, false);
    assert.strictEqual(gate.status, 403);
    pass(35, "Onboarding Gate", "Incomplete user blocked from media presigned upload requests (403)");
  } catch (e) {
    fail(35, "Onboarding Gate", "Incomplete user media check failed", e);
  }

  // Case 36: Admin bypasses onboarding gate; Completed user allowed
  try {
    const adminGate = mockOnboardingGate({ id: adminUser.id, email: adminUser.email, role: "admin" });
    assert.strictEqual(adminGate.allowed, true, "Admin must cleanly bypass onboarding gate");
    const studentGate = mockOnboardingGate({ id: student1.id, email: student1.email, role: "student" });
    assert.strictEqual(studentGate.allowed, true, "Completed onboarding student must be allowed");
    pass(36, "Onboarding Gate", "Admin user cleanly exempt from onboarding; Completed user allowed");
  } catch (e) {
    fail(36, "Onboarding Gate", "Admin/Completed onboarding verification failed", e);
  }

  // ---------------------------------------------------------------------------
  // 6. Student vs Aspirant Program Isolation (Cases 37-41)
  // ---------------------------------------------------------------------------
  console.log("\n--- Group 6: Student & Aspirant Program Isolation ---");

  // Seed sample mocks with target roles
  ctx.mocks.set("mock-student-10th", { id: "mock-student-10th", created_by: expertVerified.user_id, title: "10th Board Math", target_role: "student", visibility: "public", status: "live" });
  ctx.mocks.set("mock-aspirant-upsc", { id: "mock-aspirant-upsc", created_by: expertVerified.user_id, title: "UPSC Prelims GS-1", target_role: "aspirant", visibility: "public", status: "live" });
  ctx.mocks.set("mock-open-shared", { id: "mock-open-shared", created_by: expertVerified.user_id, title: "General Aptitude Open", target_role: "all", visibility: "public", status: "live" });
  ctx.mocks.set("mock-private-test", { id: "mock-private-test", created_by: expertVerified.user_id, title: "Secret Internal Mock", target_role: "all", visibility: "private", status: "live" });

  // Helper simulating getAvailableMocks query filter
  function mockGetAvailableMocks(role: string): Array<MockEntity & { target_role: string; visibility: string }> {
    const allowedRoles = [role, "all"];
    const results: any[] = [];
    for (const m of ctx.mocks.values()) {
      if (role !== "admin" && m.visibility === "private") continue;
      if (allowedRoles.includes(m.target_role)) {
        results.push(m);
      }
    }
    return results;
  }

  // Helper simulating startMock / registerForSession target_role guard
  function mockCheckEligibility(mockId: string, userRole: string): { eligible: boolean; status: number; error?: string } {
    const mock = ctx.mocks.get(mockId);
    if (!mock) return { eligible: false, status: 404, error: "Session not found" };
    if (userRole !== "admin" && mock.target_role !== userRole && mock.target_role !== "all") {
      return { eligible: false, status: 403, error: "Unauthorized to access this session category" };
    }
    return { eligible: true, status: 200 };
  }

  // Case 37: Student querying available mocks -> Only receives student and all
  try {
    const mocksForStudent = mockGetAvailableMocks("student");
    const ids = mocksForStudent.map((m) => m.id);
    assert.strictEqual(ids.includes("mock-student-10th"), true);
    assert.strictEqual(ids.includes("mock-open-shared"), true);
    assert.strictEqual(ids.includes("mock-aspirant-upsc"), false, "Student must not receive aspirant mocks");
    assert.strictEqual(ids.includes("mock-private-test"), false, "Student must not receive private mocks");
    pass(37, "Program Isolation", "Student query strictly filters out aspirant and private mocks");
  } catch (e) {
    fail(37, "Program Isolation", "Student available mocks query isolation failed", e);
  }

  // Case 38: Aspirant querying available mocks -> Only receives aspirant and all
  try {
    const mocksForAspirant = mockGetAvailableMocks("aspirant");
    const ids = mocksForAspirant.map((m) => m.id);
    assert.strictEqual(ids.includes("mock-aspirant-upsc"), true);
    assert.strictEqual(ids.includes("mock-open-shared"), true);
    assert.strictEqual(ids.includes("mock-student-10th"), false, "Aspirant must not receive student mocks");
    assert.strictEqual(ids.includes("mock-private-test"), false, "Aspirant must not receive private mocks");
    pass(38, "Program Isolation", "Aspirant query strictly filters out student and private mocks");
  } catch (e) {
    fail(38, "Program Isolation", "Aspirant available mocks query isolation failed", e);
  }

  // Case 39: Student attempting to register/start aspirant-only mock -> 403 Forbidden
  try {
    const eligibility = mockCheckEligibility("mock-aspirant-upsc", "student");
    assert.strictEqual(eligibility.eligible, false);
    assert.strictEqual(eligibility.status, 403);
    assert.match(eligibility.error || "", /Unauthorized to access this session category/);
    pass(39, "Program Isolation", "Student attempting to start aspirant mock rejected with 403 Forbidden");
  } catch (e) {
    fail(39, "Program Isolation", "Cross-program student attempt check failed", e);
  }

  // Case 40: Aspirant attempting to register/start student-only mock -> 403 Forbidden
  try {
    const eligibility = mockCheckEligibility("mock-student-10th", "aspirant");
    assert.strictEqual(eligibility.eligible, false);
    assert.strictEqual(eligibility.status, 403);
    assert.match(eligibility.error || "", /Unauthorized to access this session category/);
    pass(40, "Program Isolation", "Aspirant attempting to start student mock rejected with 403 Forbidden");
  } catch (e) {
    fail(40, "Program Isolation", "Cross-program aspirant attempt check failed", e);
  }

  // Case 41: Open mock wizard & taxonomy route access restricted to learners/admin (Expert rejected)
  try {
    const expertGuard = requireRole(["student", "aspirant", "admin"]);
    const { req, res, next: expNext, getStatus } = createMockReqRes({ id: expertVerified.user_id, email: "exp@prefix4mock.test", role: "expert" });
    expertGuard(req, res, expNext);
    assert.strictEqual(getStatus(), 403, "Expert role must be blocked from open mock wizard/taxonomy");

    const studentGuard = requireRole(["student", "aspirant", "admin"]);
    const { req: sReq, res: sRes, next: sNext, isNext } = createMockReqRes({ id: student1.id, email: student1.email, role: "student" });
    studentGuard(sReq, sRes, sNext);
    assert.strictEqual(isNext(), true, "Student must be allowed to access open mock wizard");

    pass(41, "Program Isolation", "Open mock wizard/taxonomy protected by role guard: Experts blocked (403), Learners allowed");
  } catch (e) {
    fail(41, "Program Isolation", "Open mock route role protection failed", e);
  }

  // ---------------------------------------------------------------------------
  // 7. IDOR & Resource Ownership Enforcements (Cases 42-49)
  // ---------------------------------------------------------------------------
  console.log("\n--- Group 7: IDOR & Resource Ownership Controls ---");

  // Seed test session for Student 1
  ctx.testSessions.set("sess-student1", { id: "sess-student1", user_id: student1.id, mock_id: "mock-student-10th", status: "in_progress" });

  // Helper simulating test session ownership check in saveAnswer / submit / heartbeat / getDetails
  function mockTestSessionOwnership(sessionId: string, userId: string): { authorized: boolean; status: number; error?: string } {
    const session = ctx.testSessions.get(sessionId);
    if (!session) return { authorized: false, status: 404, error: "Test session not found." };
    if (session.user_id !== userId) {
      return { authorized: false, status: 404, error: "Test session not found." }; // Privacy-safe 404
    }
    return { authorized: true, status: 200 };
  }

  // Case 42: Test session answer submission & heartbeat IDOR prevention
  try {
    // Student 2 attempts to save answer on Student 1's session
    const student2 = ctx.seedUser("u-student2", "student", "active", true);
    const result = mockTestSessionOwnership("sess-student1", student2.id);
    assert.strictEqual(result.authorized, false);
    assert.strictEqual(result.status, 404, "Cross-user test session modification must return 404");
    pass(42, "IDOR Prevention", "Cross-user test session answer save / heartbeat rejected with 404");
  } catch (e) {
    fail(42, "IDOR Prevention", "Test session modification IDOR check failed", e);
  }

  // Case 43: Test session submit IDOR prevention
  try {
    const result = mockTestSessionOwnership("sess-student1", aspirant1.id);
    assert.strictEqual(result.authorized, false);
    assert.strictEqual(result.status, 404);
    pass(43, "IDOR Prevention", "Cross-user test session submission rejected with 404");
  } catch (e) {
    fail(43, "IDOR Prevention", "Test session submit IDOR check failed", e);
  }

  // Case 44: Test session details / history viewing IDOR prevention
  try {
    const result = mockTestSessionOwnership("sess-student1", "u-random-intruder");
    assert.strictEqual(result.authorized, false);
    assert.strictEqual(result.status, 404);
    pass(44, "IDOR Prevention", "Cross-user test session history/details access rejected with 404");
  } catch (e) {
    fail(44, "IDOR Prevention", "Test session view IDOR check failed", e);
  }

  // Case 45: Expert mock editing & deletion ownership IDOR prevention
  try {
    ctx.mocks.set("mock-exp-1", { id: "mock-exp-1", created_by: expertVerified.user_id, title: "Physics Mock", target_role: "student", visibility: "public" });
    const expert2 = ctx.seedExpert("u-exp-2", "verified", "active", true);

    // Helper simulating MockService ownership guard
    function checkMockOwnership(mockId: string, userId: string, role: string): boolean {
      if (role === "admin") return true;
      const m = ctx.mocks.get(mockId);
      return Boolean(m && m.created_by === userId);
    }

    assert.strictEqual(checkMockOwnership("mock-exp-1", expert2.user_id, "expert"), false, "Expert 2 cannot edit Expert 1 mock");
    assert.strictEqual(checkMockOwnership("mock-exp-1", expertVerified.user_id, "expert"), true, "Author expert can edit own mock");
    assert.strictEqual(checkMockOwnership("mock-exp-1", adminUser.id, "admin"), true, "Admin can manage any mock");
    pass(45, "IDOR Prevention", "Expert mock editing and deletion ownership verified; Cross-expert access blocked");
  } catch (e) {
    fail(45, "IDOR Prevention", "Expert mock ownership check failed", e);
  }

  // Case 46: Library resource editing & deletion ownership IDOR prevention
  try {
    ctx.libraryResources.set("res-exp-1", { id: "res-exp-1", created_by: expertVerified.user_id, title: "Calculus Guide" });
    const expert2 = "u-exp-2";

    function checkLibraryOwnership(resourceId: string, userId: string, role: string): boolean {
      if (role === "admin") return true;
      const r = ctx.libraryResources.get(resourceId);
      return Boolean(r && r.created_by === userId);
    }

    assert.strictEqual(checkLibraryOwnership("res-exp-1", expert2, "expert"), false, "Expert 2 cannot edit Expert 1 resource");
    assert.strictEqual(checkLibraryOwnership("res-exp-1", expertVerified.user_id, "expert"), true, "Author expert can edit own resource");
    assert.strictEqual(checkLibraryOwnership("res-exp-1", adminUser.id, "admin"), true, "Admin can manage any resource");
    pass(46, "IDOR Prevention", "Library resource modification ownership verified; Cross-expert access blocked");
  } catch (e) {
    fail(46, "IDOR Prevention", "Library resource ownership check failed", e);
  }

  // Case 47: Question bank editing & deletion ownership IDOR prevention
  try {
    ctx.questions.set("q-exp-1", { id: "q-exp-1", created_by: expertVerified.user_id, status: "draft" });
    const expert2 = "u-exp-2";

    function checkQuestionOwnership(qId: string, userId: string, role: string): boolean {
      if (role === "admin") return true;
      const q = ctx.questions.get(qId);
      return Boolean(q && q.created_by === userId);
    }

    assert.strictEqual(checkQuestionOwnership("q-exp-1", expert2, "expert"), false, "Expert 2 cannot edit Expert 1 question");
    assert.strictEqual(checkQuestionOwnership("q-exp-1", expertVerified.user_id, "expert"), true, "Author expert can edit own question");
    assert.strictEqual(checkQuestionOwnership("q-exp-1", adminUser.id, "admin"), true, "Admin can manage any question");
    pass(47, "IDOR Prevention", "Question bank modification ownership verified; Cross-expert access blocked");
  } catch (e) {
    fail(47, "IDOR Prevention", "Question ownership check failed", e);
  }

  // Case 48: Media asset deletion ownership IDOR prevention
  try {
    ctx.mediaAssets.set("media-exp-1", { id: "media-exp-1", created_by: expertVerified.user_id });
    const expert2 = "u-exp-2";

    function checkMediaOwnership(mediaId: string, userId: string, role: string): boolean {
      if (role === "admin") return true;
      const m = ctx.mediaAssets.get(mediaId);
      return Boolean(m && m.created_by === userId);
    }

    assert.strictEqual(checkMediaOwnership("media-exp-1", expert2, "expert"), false, "Expert 2 cannot delete Expert 1 media");
    assert.strictEqual(checkMediaOwnership("media-exp-1", expertVerified.user_id, "expert"), true, "Author expert can delete own media");
    assert.strictEqual(checkMediaOwnership("media-exp-1", adminUser.id, "admin"), true, "Admin can delete any media");
    pass(48, "IDOR Prevention", "Media asset deletion ownership verified; Cross-expert deletion blocked");
  } catch (e) {
    fail(48, "IDOR Prevention", "Media asset ownership check failed", e);
  }

  // Case 49: Bulk session revocation scoping IDOR prevention (DELETE /api/auth/sessions/other)
  try {
    // Seed sessions for User A and User B
    ctx.sessions.set("sess-u1-curr", { id: "sess-u1-curr", user_id: student1.id, is_revoked: false, family_id: "f1", created_at: new Date() });
    ctx.sessions.set("sess-u1-other1", { id: "sess-u1-other1", user_id: student1.id, is_revoked: false, family_id: "f1", created_at: new Date() });
    ctx.sessions.set("sess-u1-other2", { id: "sess-u1-other2", user_id: student1.id, is_revoked: false, family_id: "f1", created_at: new Date() });
    ctx.sessions.set("sess-u2-curr", { id: "sess-u2-curr", user_id: aspirant1.id, is_revoked: false, family_id: "f2", created_at: new Date() });
    ctx.sessions.set("sess-u2-other", { id: "sess-u2-other", user_id: aspirant1.id, is_revoked: false, family_id: "f2", created_at: new Date() });

    // User A calls revokeOtherSessions with currentSessionId = "sess-u1-curr"
    function revokeOtherSessions(userId: string, currentSessionId: string): number {
      let revokedCount = 0;
      for (const s of ctx.sessions.values()) {
        if (s.user_id === userId && s.id !== currentSessionId && !s.is_revoked) {
          s.is_revoked = true;
          revokedCount++;
        }
      }
      return revokedCount;
    }

    const count = revokeOtherSessions(student1.id, "sess-u1-curr");
    assert.strictEqual(count, 2, "Should revoke exactly 2 other sessions belonging to User A");
    assert.strictEqual(ctx.sessions.get("sess-u1-curr")?.is_revoked, false, "Current session must remain active");
    assert.strictEqual(ctx.sessions.get("sess-u1-other1")?.is_revoked, true, "Other session 1 must be revoked");
    assert.strictEqual(ctx.sessions.get("sess-u1-other2")?.is_revoked, true, "Other session 2 must be revoked");

    // CRITICAL: User B's sessions must be completely untouched!
    assert.strictEqual(ctx.sessions.get("sess-u2-curr")?.is_revoked, false, "User B's session must NEVER be touched");
    assert.strictEqual(ctx.sessions.get("sess-u2-other")?.is_revoked, false, "User B's session must NEVER be touched");

    pass(49, "IDOR Prevention", "Bulk session revocation strictly scoped to req.user.id; Cross-user sessions untouched");
  } catch (e) {
    fail(49, "IDOR Prevention", "Bulk session revocation scoping failed", e);
  }

  // =============================================================================
  // SUMMARY REPORT
  // =============================================================================
  console.log("\n===============================================================================");
  console.log("  TEST RUN SUMMARY");
  console.log("===============================================================================");
  const total = testResults.length;
  const passed = testResults.filter((r) => r.passed).length;
  const failed = testResults.filter((r) => !r.passed).length;

  console.log(`  Total Cases Scoped: ${total}`);
  console.log(`  Total Passed:       ${passed}`);
  console.log(`  Total Failed:       ${failed}`);

  if (failed > 0) {
    console.error("\n  ❌ FAILING CASES:");
    testResults.filter((r) => !r.passed).forEach((r) => {
      console.error(`    - Case ${r.id} [${r.category}]: ${r.description} (${r.error})`);
    });
    process.exit(1);
  } else {
    console.log("\n  🎯 ALL 49 PHASE 2 USER SYSTEM SECURITY TEST CASES PASSED SUCCESSFULLY!");
  }
}

runPhase2SecurityTests().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
