import { RankingsService } from "../services/rankings.service";
import { createApp } from "../app";
import http from "http";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";

interface TestReport {
  name: string;
  passed: boolean;
  details: string;
}

const reports: TestReport[] = [];

function assert(condition: boolean, name: string, details: string) {
  reports.push({
    name,
    passed: condition,
    details: condition ? details : `FAILED: ${details}`,
  });
  console.log(`${condition ? "✅ PASS" : "❌ FAIL"}: ${name} - ${details}`);
}

async function runPhase2SecurityVerification() {
  console.log("===============================================================");
  console.log("PREFIX4MOCK — LEADERBOARD REMEDIATION PHASE 2 SECURITY TESTS");
  console.log("===============================================================\n");

  const SUPER_ADMIN_ID = "f7167705-38e7-4c4e-ab0e-cba9441f55d6";
  const REGULAR_ADMIN_ID = "03d672b1-d678-4460-a512-a914aafbc054";
  const STUDENT_ID = "6ab783df-dead-44c2-8057-d589fa262df3";
  const EXPERT_ID = "94727ac1-2f7c-40ee-ba01-cc2d237d2113";

  const superAdminCaller = { id: SUPER_ADMIN_ID, role: "admin" };
  const regularAdminCaller = { id: REGULAR_ADMIN_ID, role: "admin" };
  const studentCaller = { id: STUDENT_ID, role: "student" };
  const expertCaller = { id: EXPERT_ID, role: "expert" };

  // --------------------------------------------------------------------------
  // TEST GROUP 1: SuperAdmin Resolution (resolveIsSuperAdmin)
  // --------------------------------------------------------------------------
  console.log("--- 1. Testing SuperAdmin Resolution ---");

  const unauthSuper = await RankingsService.resolveIsSuperAdmin(undefined);
  assert(!unauthSuper, "Unauthenticated Caller is not SuperAdmin", `Result: ${unauthSuper}`);

  const studentSuper = await RankingsService.resolveIsSuperAdmin(studentCaller as any);
  assert(!studentSuper, "Student is not SuperAdmin", `Result: ${studentSuper}`);

  const expertSuper = await RankingsService.resolveIsSuperAdmin(expertCaller as any);
  assert(!expertSuper, "Expert is not SuperAdmin", `Result: ${expertSuper}`);

  const regularAdminSuper = await RankingsService.resolveIsSuperAdmin(regularAdminCaller as any);
  assert(!regularAdminSuper, "Regular Admin without admin_profiles record is not SuperAdmin", `Result: ${regularAdminSuper}`);

  const superAdminSuper = await RankingsService.resolveIsSuperAdmin(superAdminCaller as any);
  assert(superAdminSuper, "Verified SuperAdmin in admin_profiles resolves to SuperAdmin", `Result: ${superAdminSuper}`);

  const explicitProfileSuper = await RankingsService.resolveIsSuperAdmin({
    id: "custom-admin",
    role: "admin",
    adminProfile: { admin_level: "super_admin" },
  });
  assert(explicitProfileSuper, "Admin with adminProfile.admin_level === 'super_admin' resolves to true", `Result: ${explicitProfileSuper}`);

  const explicitProfileRegular = await RankingsService.resolveIsSuperAdmin({
    id: "custom-admin-2",
    role: "admin",
    adminProfile: { admin_level: "admin" },
  });
  assert(!explicitProfileRegular, "Admin with adminProfile.admin_level === 'admin' resolves to false", `Result: ${explicitProfileRegular}`);

  // --------------------------------------------------------------------------
  // TEST GROUP 2: Rankings Summary Authorization
  // --------------------------------------------------------------------------
  console.log("\n--- 2. Testing Rankings Summary Authorization ---");

  const unauthSummary = await RankingsService.getRankingsSummary("student", undefined);
  assert(!unauthSummary.success, "Unauthenticated summary request is rejected", `Error: ${unauthSummary.error}`);

  const studentSummary = await RankingsService.getRankingsSummary("student", studentCaller as any);
  assert(!studentSummary.success, "Student summary request is rejected", `Error: ${studentSummary.error}`);

  const regularAdminSummary = await RankingsService.getRankingsSummary("student", regularAdminCaller as any);
  assert(regularAdminSummary.success && regularAdminSummary.data !== null, "Regular Admin can view summary", `Avg score: ${regularAdminSummary.data?.student?.avg_score}`);

  const superAdminSummary = await RankingsService.getRankingsSummary("student", superAdminCaller as any);
  assert(superAdminSummary.success && superAdminSummary.data !== null, "Super Admin can view summary", `Avg score: ${superAdminSummary.data?.student?.avg_score}`);

  // --------------------------------------------------------------------------
  // TEST GROUP 3: Rankings List Authorization & Server-Side PII Masking
  // --------------------------------------------------------------------------
  console.log("\n--- 3. Testing Rankings List Security & PII Protection ---");

  const unauthList = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, undefined);
  assert(!unauthList.success && unauthList.rows?.length === 0, "Unauthenticated list request rejected", `Rows: ${unauthList.rows?.length}`);

  const studentList = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, studentCaller as any);
  assert(!studentList.success && studentList.rows?.length === 0, "Student list request rejected", `Rows: ${studentList.rows?.length}`);

  const regularAdminList = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, regularAdminCaller as any);
  assert(regularAdminList.success === true && regularAdminList.isSuperAdmin === false, "Regular Admin list access has isSuperAdmin: false", `isSuperAdmin: ${regularAdminList.isSuperAdmin}`);

  // Verify PII Masking for Regular Admin
  const sampleRegularRow = regularAdminList.rows?.[0];
  const regularEmail = sampleRegularRow?.email || "";
  const regularPhone = sampleRegularRow?.phone || "";
  const isEmailMasked = regularEmail.includes("*");
  assert(
    isEmailMasked,
    "Regular Admin receives MASKED email in list",
    `Masked email: ${regularEmail} (contains asterisks: ${isEmailMasked})`
  );

  const superAdminList = await RankingsService.getRankingsList({
    role: "student",
    search: "",
    page: 1,
    limit: 10,
    sortBy: "rank",
    sortOrder: "ASC",
    filters: {},
  }, superAdminCaller as any);
  assert(superAdminList.success === true && superAdminList.isSuperAdmin === true, "Super Admin list access has isSuperAdmin: true", `isSuperAdmin: ${superAdminList.isSuperAdmin}`);

  // Verify Unmasked PII for Super Admin
  const sampleSuperRow = superAdminList.rows?.[0];
  const superEmail = sampleSuperRow?.email || "";
  const isSuperEmailUnmasked = !superEmail.includes("*") && superEmail.includes("@");
  assert(
    isSuperEmailUnmasked,
    "Super Admin receives UNMASKED cleartext email in list",
    `Cleartext email: ${superEmail}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 4: Candidate Analytics Detail Drawer Security & PII Protection
  // --------------------------------------------------------------------------
  console.log("\n--- 4. Testing Candidate Analytics Detail Drawer Security & PII ---");

  const targetCandidateId = sampleSuperRow?.id || STUDENT_ID;

  const unauthAnalytics = await RankingsService.getUserRankingsAnalytics(targetCandidateId, "student", undefined);
  assert(!unauthAnalytics.success, "Unauthenticated analytics request rejected", `Error: ${unauthAnalytics.error}`);

  const studentAnalytics = await RankingsService.getUserRankingsAnalytics(targetCandidateId, "student", studentCaller as any);
  assert(!studentAnalytics.success, "Student analytics request rejected", `Error: ${studentAnalytics.error}`);

  const regularAdminAnalytics = await RankingsService.getUserRankingsAnalytics(targetCandidateId, "student", regularAdminCaller as any);
  assert(regularAdminAnalytics.success === true && regularAdminAnalytics.data !== null, "Regular Admin can load candidate analytics", `Candidate: ${regularAdminAnalytics.data?.name}`);

  const regAnalyticsEmail = regularAdminAnalytics.data?.email || "";
  assert(
    regAnalyticsEmail.includes("*"),
    "Candidate Analytics Drawer email is MASKED for Regular Admin",
    `Drawer Email: ${regAnalyticsEmail}`
  );

  const superAdminAnalytics = await RankingsService.getUserRankingsAnalytics(targetCandidateId, "student", superAdminCaller as any);
  assert(superAdminAnalytics.success === true && superAdminAnalytics.data !== null, "Super Admin can load candidate analytics", `Candidate: ${superAdminAnalytics.data?.name}`);

  const superAnalyticsEmail = superAdminAnalytics.data?.email || "";
  assert(
    !superAnalyticsEmail.includes("*") && superAnalyticsEmail.includes("@"),
    "Candidate Analytics Drawer email is UNMASKED for Super Admin",
    `Drawer Email: ${superAnalyticsEmail}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 5: Candidate Notes Security
  // --------------------------------------------------------------------------
  console.log("\n--- 5. Testing Candidate Notes Security ---");

  const unauthNotes = await RankingsService.saveUserRankingsNotes(REGULAR_ADMIN_ID, targetCandidateId, "Notes", "Feedback", undefined);
  assert(!unauthNotes.success, "Unauthenticated notes save rejected", `Error: ${unauthNotes.error}`);

  const spoofedNotes = await RankingsService.saveUserRankingsNotes(SUPER_ADMIN_ID, targetCandidateId, "Notes", "Feedback", regularAdminCaller as any);
  assert(!spoofedNotes.success, "Caller cannot spoof another admin's ID to save notes", `Error: ${spoofedNotes.error}`);

  const validNotes = await RankingsService.saveUserRankingsNotes(REGULAR_ADMIN_ID, targetCandidateId, "Admin observation notes", "Expert review feedback", regularAdminCaller as any);
  assert(validNotes.success === true, "Legitimate Admin can save candidate notes", "Saved successfully");

  // --------------------------------------------------------------------------
  // TEST GROUP 6: Express Route Protection & HTTP Middleware
  // --------------------------------------------------------------------------
  console.log("\n--- 6. Testing Express Route Protection & HTTP Middleware ---");

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // Test 6.1: Unauthenticated requests return 401
    const resSummaryNoAuth = await fetch(`${baseUrl}/api/rankings/summary?role=student`);
    assert(resSummaryNoAuth.status === 401, "GET /api/rankings/summary without token returns 401", `Status: ${resSummaryNoAuth.status}`);

    const resListNoAuth = await fetch(`${baseUrl}/api/rankings/list?role=student`);
    assert(resListNoAuth.status === 401, "GET /api/rankings/list without token returns 401", `Status: ${resListNoAuth.status}`);

    const resAnalyticsNoAuth = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/analytics?role=student`);
    assert(resAnalyticsNoAuth.status === 401, "GET /api/rankings/user/:id/analytics without token returns 401", `Status: ${resAnalyticsNoAuth.status}`);

    const resNotesNoAuth = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminNotes: "Test" }),
    });
    assert(resNotesNoAuth.status === 401, "POST /api/rankings/user/:id/notes without token returns 401", `Status: ${resNotesNoAuth.status}`);

    // Create real tokens for Student and Admin
    const studentUserObj: AuthenticatedUser = {
      id: STUDENT_ID,
      email: "student@test.com",
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    };
    const studentSession = await SessionService.createSession(studentUserObj);

    const resStudentList = await fetch(`${baseUrl}/api/rankings/list?role=student`, {
      headers: { Authorization: `Bearer ${studentSession.accessToken}` },
    });
    assert(resStudentList.status === 403, "GET /api/rankings/list with Student token returns 403 Forbidden", `Status: ${resStudentList.status}`);

    // Regular Admin Token
    const regularAdminUserObj: AuthenticatedUser = {
      id: REGULAR_ADMIN_ID,
      email: "admin@test.com",
      role: "admin",
      accountStatus: "active",
      onboardingCompleted: true,
    };
    const regularAdminSession = await SessionService.createSession(regularAdminUserObj);

    const resAdminList = await fetch(`${baseUrl}/api/rankings/list?role=student`, {
      headers: { Authorization: `Bearer ${regularAdminSession.accessToken}` },
    });
    const adminJson: any = await resAdminList.json();
    assert(resAdminList.status === 200, "GET /api/rankings/list with Admin token returns 200 OK", `Status: ${resAdminList.status}`);
    assert(
      adminJson.data?.isSuperAdmin === false,
      "HTTP response for Regular Admin correctly sets isSuperAdmin: false",
      `isSuperAdmin: ${adminJson.data?.isSuperAdmin}`
    );
    assert(
      adminJson.data?.rows?.[0]?.email.includes("*"),
      "HTTP response for Regular Admin returns masked email",
      `Email: ${adminJson.data?.rows?.[0]?.email}`
    );

    // Super Admin Token
    const superAdminUserObj: AuthenticatedUser = {
      id: SUPER_ADMIN_ID,
      email: "superadmin@test.com",
      role: "admin",
      accountStatus: "active",
      onboardingCompleted: true,
    };
    const superAdminSession = await SessionService.createSession(superAdminUserObj);

    const resSuperList = await fetch(`${baseUrl}/api/rankings/list?role=student`, {
      headers: { Authorization: `Bearer ${superAdminSession.accessToken}` },
    });
    const superJson: any = await resSuperList.json();
    assert(resSuperList.status === 200, "GET /api/rankings/list with SuperAdmin token returns 200 OK", `Status: ${resSuperList.status}`);
    assert(
      superJson.data?.isSuperAdmin === true,
      "HTTP response for Super Admin correctly sets isSuperAdmin: true",
      `isSuperAdmin: ${superJson.data?.isSuperAdmin}`
    );
    assert(
      !superJson.data?.rows?.[0]?.email.includes("*") && superJson.data?.rows?.[0]?.email.includes("@"),
      "HTTP response for Super Admin returns unmasked email",
      `Email: ${superJson.data?.rows?.[0]?.email}`
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // --------------------------------------------------------------------------
  // TEST GROUP 7: Phase 1 Ranking Integrity Regression Verification
  // --------------------------------------------------------------------------
  console.log("\n--- 7. Testing Phase 1 Ranking Integrity Regression ---");

  const rank1Student = superAdminList.rows?.[0];
  assert(rank1Student?.rank === 1, "Rank #1 is correctly assigned", `Top student rank: ${rank1Student?.rank}`);
  assert(
    rank1Student?.email === "day2_student@prefix4mock.com" && parseFloat(rank1Student?.score || "0") > 0,
    "Highest performer receives Rank #1",
    `Top student: ${rank1Student?.email}, score: ${rank1Student?.score}`
  );

  // Deterministic rank ordering across rows
  let monotonic = true;
  for (let i = 1; i < (superAdminList.rows?.length || 0); i++) {
    if (superAdminList.rows[i].rank <= superAdminList.rows[i - 1].rank) {
      monotonic = false;
      break;
    }
  }
  assert(monotonic, "Rankings are strictly monotonically increasing (1, 2, 3...)", `Checked ${superAdminList.rows?.length} rows`);

  console.log("\n===============================================================");
  console.log(`TOTAL TESTS: ${reports.length} | PASSED: ${reports.filter(r => r.passed).length} | FAILED: ${reports.filter(r => !r.passed).length}`);
  console.log("===============================================================");

  const allPassed = reports.every(r => r.passed);
  if (!allPassed) {
    console.error("❌ Some Phase 2 security tests failed.");
    process.exit(1);
  } else {
    console.log("🎉 ALL PHASE 2 SECURITY & AUTHORIZATION TESTS PASSED!");
  }
}

runPhase2SecurityVerification()
  .catch((err) => {
    console.error("Fatal test error:", err);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect().catch(() => {});
  });
