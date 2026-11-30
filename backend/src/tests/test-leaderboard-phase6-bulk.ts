import { RankingsService } from "../services/rankings.service";
import { prisma } from "../config/prisma";
import { createApp } from "../app";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import http from "http";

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

async function runPhase6BulkVerification() {
  console.log("==========================================================================");
  console.log("PREFIX4MOCK — LEADERBOARD REMEDIATION PHASE 6 BULK ACTIONS TESTS");
  console.log("==========================================================================\n");

  const SUPER_ADMIN_ID = "f7167705-38e7-4c4e-ab0e-cba9441f55d6";
  const REGULAR_ADMIN_ID = "03d672b1-d678-4460-a512-a914aafbc054";
  const STUDENT_ID = "6ab783df-dead-44c2-8057-d589fa262df3";

  const superAdminCaller = { id: SUPER_ADMIN_ID, email: "superadmin@prefix4mock.com", role: "admin" };
  const regularAdminCaller = { id: REGULAR_ADMIN_ID, email: "admin@prefix4mock.com", role: "admin" };
  const studentCaller = { id: STUDENT_ID, email: "student@prefix4mock.com", role: "student" };

  // Fetch real target candidates for testing
  const candidates = await prisma.$queryRaw<Array<{ user_id: string }>>`
    SELECT user_id FROM public.student_profiles LIMIT 3
  `;
  const targetCandidateId = candidates[0]?.user_id || "e0d5f841-687d-482f-bd90-c043eeb629f8";
  const secondCandidateId = candidates[1]?.user_id || "d1d5f841-687d-482f-bd90-c043eeb629f9";

  // --------------------------------------------------------------------------
  // TEST GROUP 1: Database Table Existence & Audit Log Schema
  // --------------------------------------------------------------------------
  console.log("--- 1. Testing Database Schema & Audit Log Readiness ---");

  const usersEnumCheck = await prisma.$queryRaw<Array<{ data_type: string; udt_name: string }>>`
    SELECT data_type, udt_name 
    FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'account_status'
  `;
  assert(
    usersEnumCheck.length > 0 && usersEnumCheck[0].udt_name === "account_status_enum",
    "Database: users.account_status column enum",
    `users.account_status exists as ${usersEnumCheck[0]?.udt_name || 'missing'}`
  );

  const auditLogCols = await prisma.$queryRaw<Array<{ column_name: string }>>`
    SELECT column_name 
    FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'audit_logs'
  `;
  const auditColNames = auditLogCols.map(c => c.column_name);
  assert(
    auditColNames.includes("actor_user_id") && auditColNames.includes("action") && auditColNames.includes("resource_id"),
    "Database: audit_logs schema verification",
    `audit_logs has essential columns: ${auditColNames.filter(c => ['actor_user_id', 'action', 'resource_id', 'reason'].includes(c)).join(', ')}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 2: Bulk Action Authorization & Parameter Validations
  // --------------------------------------------------------------------------
  console.log("\n--- 2. Testing Bulk Action Authorization & Security Gates ---");

  // Non-admin rejection
  const nonAdminRes = await RankingsService.executeBulkAction(
    "verify",
    [targetCandidateId],
    "Automated test",
    studentCaller as any
  );
  assert(
    !nonAdminRes.success && (nonAdminRes.error?.includes("Unauthorized") || nonAdminRes.error?.includes("Forbidden") || nonAdminRes.error?.includes("Access Denied")),
    "Security: Reject non-admin role from bulk actions",
    `Non-admin rejected with: ${nonAdminRes.error}`
  );

  // Regular admin rejection (SuperAdmin required)
  const regAdminRes = await RankingsService.executeBulkAction(
    "verify",
    [targetCandidateId],
    "Automated test",
    regularAdminCaller as any
  );
  assert(
    !regAdminRes.success && (regAdminRes.error?.includes("Super Administrator") || regAdminRes.error?.includes("Super Admin")),
    "Security: Reject regular admin from status modifications (SuperAdmin required)",
    `Regular admin blocked: ${regAdminRes.error}`
  );

  // Empty userIds rejection
  const emptyRes = await RankingsService.executeBulkAction(
    "verify",
    [],
    "Empty batch test",
    superAdminCaller as any
  );
  assert(
    !emptyRes.success && emptyRes.error?.includes("No candidate IDs provided"),
    "Validation: Reject empty candidate ID array",
    `Empty batch rejected: ${emptyRes.error}`
  );

  // Max batch size limit (> 100)
  const hugeIds = Array.from({ length: 101 }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`);
  const hugeRes = await RankingsService.executeBulkAction(
    "verify",
    hugeIds,
    "Huge batch test",
    superAdminCaller as any
  );
  assert(
    !hugeRes.success && hugeRes.error?.includes("maximum limit of 100"),
    "Validation: Enforce 100 candidate maximum batch limit",
    `Huge batch rejected: ${hugeRes.error}`
  );

  // Self-suspension prevention
  const selfSuspendRes = await RankingsService.executeBulkAction(
    "suspend",
    [SUPER_ADMIN_ID],
    "Self suspend test",
    superAdminCaller as any
  );
  assert(
    selfSuspendRes.failedCount === 1 && (selfSuspendRes.failedItems?.[0]?.reason || "").includes("Self-action prohibited"),
    "Safety: Prevent SuperAdmin from suspending own account in bulk action",
    `Self-suspension safely intercepted: ${selfSuspendRes.failedItems?.[0]?.reason}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 3: Bulk Status Modification & Audit Log Integrity
  // --------------------------------------------------------------------------
  console.log("\n--- 3. Testing Bulk Status Mutations & Audit Log Persistence ---");

  // 1. Bulk Verify
  const verifyRes = await RankingsService.executeBulkAction(
    "verify",
    [targetCandidateId],
    "Verification Phase 6 test",
    superAdminCaller as any
  );
  assert(
    verifyRes.success && verifyRes.processedCount === 1,
    "Mutation: Bulk verify execution succeeds",
    `Processed count: ${verifyRes.processedCount}, action: ${verifyRes.action}`
  );

  // Check actual user table status
  const verifiedUser = await prisma.$queryRaw<Array<{ account_status: string }>>`
    SELECT account_status::text FROM public.users WHERE id = ${targetCandidateId}::uuid
  `;
  assert(
    verifiedUser[0]?.account_status === "approved",
    "Database: Candidate account_status updated to 'approved'",
    `Current status in DB: ${verifiedUser[0]?.account_status}`
  );

  // Check audit log entry
  const auditLogsVerify = await prisma.$queryRaw<Array<{ action: string; resource_id: string; reason: string }>>`
    SELECT action, resource_id::text, reason 
    FROM public.audit_logs 
    WHERE resource_id = ${targetCandidateId}::uuid 
    ORDER BY created_at DESC LIMIT 1
  `;
  assert(
    auditLogsVerify.length > 0 && auditLogsVerify[0].action === "candidate_verify",
    "Audit Trail: Bulk verify recorded in audit_logs",
    `Logged action: ${auditLogsVerify[0]?.action}, reason: ${auditLogsVerify[0]?.reason}`
  );

  // 2. Bulk Suspend
  const suspendRes = await RankingsService.executeBulkAction(
    "suspend",
    [targetCandidateId],
    "Suspending for Phase 6 test",
    superAdminCaller as any
  );
  assert(
    suspendRes.success && suspendRes.processedCount === 1,
    "Mutation: Bulk suspend execution succeeds",
    `Processed count: ${suspendRes.processedCount}`
  );

  const suspendedUser = await prisma.$queryRaw<Array<{ account_status: string }>>`
    SELECT account_status::text FROM public.users WHERE id = ${targetCandidateId}::uuid
  `;
  assert(
    suspendedUser[0]?.account_status === "suspended",
    "Database: Candidate account_status updated to 'suspended'",
    `Current status in DB: ${suspendedUser[0]?.account_status}`
  );

  const auditLogsSuspend = await prisma.$queryRaw<Array<{ action: string; resource_id: string }>>`
    SELECT action, resource_id::text 
    FROM public.audit_logs 
    WHERE resource_id = ${targetCandidateId}::uuid 
    ORDER BY created_at DESC LIMIT 1
  `;
  assert(
    auditLogsSuspend.length > 0 && auditLogsSuspend[0].action === "candidate_suspend",
    "Audit Trail: Bulk suspend recorded in audit_logs",
    `Logged action: ${auditLogsSuspend[0]?.action}`
  );

  // 3. Bulk Activate
  const activateRes = await RankingsService.executeBulkAction(
    "activate",
    [targetCandidateId],
    "Reactivating account for Phase 6 test",
    superAdminCaller as any
  );
  assert(
    activateRes.success && activateRes.processedCount === 1,
    "Mutation: Bulk activate execution succeeds",
    `Processed count: ${activateRes.processedCount}`
  );

  const activatedUser = await prisma.$queryRaw<Array<{ account_status: string }>>`
    SELECT account_status::text FROM public.users WHERE id = ${targetCandidateId}::uuid
  `;
  assert(
    activatedUser[0]?.account_status === "active",
    "Database: Candidate account_status restored to 'active'",
    `Current status in DB: ${activatedUser[0]?.account_status}`
  );

  // 4. Partial failure handling (mix of valid and non-existent IDs)
  const nonExistentId = "99999999-9999-9999-9999-999999999999";
  const partialRes = await RankingsService.executeBulkAction(
    "verify",
    [targetCandidateId, nonExistentId],
    "Partial failure test",
    superAdminCaller as any
  );
  assert(
    partialRes.success && partialRes.processedCount === 1 && partialRes.failedCount === 1,
    "Robustness: Partial failure correctly reports both success and failures",
    `Processed: ${partialRes.processedCount}, Failed: ${partialRes.failedCount}, Failed reason: ${partialRes.failedItems?.[0]?.reason}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 4: Individual Status Update (`updateCandidateStatus`)
  // --------------------------------------------------------------------------
  console.log("\n--- 4. Testing Individual Status Management ---");

  // Regular admin rejected
  const regSingleRes = await RankingsService.updateCandidateStatus(
    targetCandidateId,
    "suspended",
    "Test reason",
    regularAdminCaller as any
  );
  assert(
    !regSingleRes.success && (regSingleRes.error?.includes("Super Administrator") || regSingleRes.error?.includes("Super Admin")),
    "Security: Single status update rejects regular admin",
    `Blocked with: ${regSingleRes.error}`
  );

  // SuperAdmin self-suspension blocked
  const selfSingleRes = await RankingsService.updateCandidateStatus(
    SUPER_ADMIN_ID,
    "suspended",
    "Self suspend test",
    superAdminCaller as any
  );
  assert(
    !selfSingleRes.success && selfSingleRes.error?.includes("Self-action prohibited"),
    "Safety: Single status update prevents self-suspension",
    `Self-suspend prevented: ${selfSingleRes.error}`
  );

  // SuperAdmin successful update
  const singleSuccessRes = await RankingsService.updateCandidateStatus(
    targetCandidateId,
    "approved",
    "Single verify test",
    superAdminCaller as any
  );
  assert(
    singleSuccessRes.success && singleSuccessRes.data?.newStatus === "approved",
    "Mutation: Single candidate status update successfully updates account",
    `Previous: ${singleSuccessRes.data?.previousStatus}, New: ${singleSuccessRes.data?.newStatus}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 5: Authentic CSV Export Engine (`exportRankingsCSV`)
  // --------------------------------------------------------------------------
  console.log("\n--- 5. Testing Authentic Database CSV Export Engine ---");

  // Unauthorized export rejected
  const anonExport = await RankingsService.exportRankingsCSV({ role: "student" }, undefined as any);
  assert(
    !anonExport.success && anonExport.error?.includes("Unauthorized"),
    "Security: Export rejects unauthenticated request",
    `Blocked: ${anonExport.error}`
  );

  // SuperAdmin student export (cleartext PII)
  const superExport = await RankingsService.exportRankingsCSV(
    { role: "student", period: "30d" },
    superAdminCaller as any
  );
  assert(
    superExport.success && Boolean(superExport.data?.csv) && superExport.data!.csv.includes("Rank,Candidate Name,Unique ID,Email"),
    "Export: SuperAdmin student CSV includes required columns and header",
    `Row count: ${superExport.data?.rowCount}, Filename: ${superExport.data?.filename}`
  );

  // Verify SuperAdmin receives unmasked email in CSV
  const superCsvLines = (superExport.data?.csv || "").split("\r\n");
  const hasUnmaskedEmail = superCsvLines.some(line => line.includes("@") && !line.includes("***"));
  assert(
    hasUnmaskedEmail,
    "Security: SuperAdmin export receives unmasked cleartext emails",
    "Unmasked email found in SuperAdmin CSV export"
  );

  // Regular Admin student export (Phase 2 masked PII)
  const regExport = await RankingsService.exportRankingsCSV(
    { role: "student", period: "30d" },
    regularAdminCaller as any
  );
  assert(
    regExport.success && Boolean(regExport.data?.csv),
    "Export: Regular admin can export with Phase 2 PII protections",
    `Row count: ${regExport.data?.rowCount}`
  );

  const regCsvLines = (regExport.data?.csv || "").split("\r\n");
  const allMaskedOrNone = regCsvLines.slice(1).every(line => !line.includes("@") || line.includes("***"));
  assert(
    allMaskedOrNone,
    "Security: Regular admin export enforces email masking (Phase 2 PII enforcement)",
    "Candidate emails masked in Regular Admin CSV export"
  );

  // Aspirant CSV export columns
  const aspirantExport = await RankingsService.exportRankingsCSV(
    { role: "aspirant", period: "30d" },
    superAdminCaller as any
  );
  assert(
    aspirantExport.success && (aspirantExport.data?.csv || "").includes("AIR Rank,Candidate Name,Unique ID,Email,Account Status,Target Exam,Exam Category,Mocks Taken"),
    "Export: Aspirant CSV includes aspirant-specific academic headers",
    "Headers verified for aspirant role"
  );

  // Expert CSV export columns
  const expertExport = await RankingsService.exportRankingsCSV(
    { role: "expert", period: "30d" },
    superAdminCaller as any
  );
  assert(
    expertExport.success && (expertExport.data?.csv || "").includes("Rank,Expert Name,Unique ID,Email,Account Status,Subject,Questions Created,Approved Questions,Approval Rating"),
    "Export: Expert CSV includes SME-specific metrics headers",
    "Headers verified for expert role"
  );

  // Export filtered by userIds (selected rows export)
  const selectedExport = await RankingsService.exportRankingsCSV(
    { role: "student", userIds: [targetCandidateId] },
    superAdminCaller as any
  );
  assert(
    selectedExport.success && selectedExport.data?.rowCount === 1,
    "Export: Filtering by selected userIds exports exactly selected candidates",
    `Exported row count: ${selectedExport.data?.rowCount}`
  );

  // --------------------------------------------------------------------------
  // TEST GROUP 6: HTTP Routes & Security Endpoints
  // --------------------------------------------------------------------------
  console.log("\n--- 6. Testing HTTP Routes & Express Middleware ---");

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated POST /api/rankings/bulk-action -> 401
    const unauthBulk = await fetch(`${baseUrl}/api/rankings/bulk-action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify", userIds: [targetCandidateId] }),
    });
    assert(
      unauthBulk.status === 401,
      "HTTP Route: POST /api/rankings/bulk-action rejects unauthenticated caller with 401",
      `Status code: ${unauthBulk.status}`
    );

    // 2. Unauthenticated POST /api/rankings/user/:userId/status -> 401
    const unauthStatus = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved" }),
    });
    assert(
      unauthStatus.status === 401,
      "HTTP Route: POST /api/rankings/user/:userId/status rejects unauthenticated caller with 401",
      `Status code: ${unauthStatus.status}`
    );

    // 3. Unauthenticated GET /api/rankings/export -> 401
    const unauthExportGet = await fetch(`${baseUrl}/api/rankings/export?role=student`, {
      method: "GET",
    });
    assert(
      unauthExportGet.status === 401,
      "HTTP Route: GET /api/rankings/export rejects unauthenticated caller with 401",
      `Status code: ${unauthExportGet.status}`
    );

    // 4. Unauthenticated POST /api/rankings/export -> 401
    const unauthExportPost = await fetch(`${baseUrl}/api/rankings/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "student" }),
    });
    assert(
      unauthExportPost.status === 401,
      "HTTP Route: POST /api/rankings/export rejects unauthenticated caller with 401",
      `Status code: ${unauthExportPost.status}`
    );

    // 5. Authenticated SuperAdmin POST /api/rankings/export -> 200 with text/csv
    const superAdminSession = await SessionService.createSession({
      id: SUPER_ADMIN_ID,
      email: "superadmin@prefix4mock.com",
      role: "admin",
      is_super_admin: true,
    } as AuthenticatedUser);

    const superExportRes = await fetch(`${baseUrl}/api/rankings/export`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${superAdminSession.token}`,
      },
      body: JSON.stringify({ role: "student", period: "30d" }),
    });
    const contentType = superExportRes.headers.get("content-type") || "";
    const disposition = superExportRes.headers.get("content-disposition") || "";
    assert(
      superExportRes.status === 200 && contentType.includes("text/csv") && disposition.includes("attachment"),
      "HTTP Route: Authenticated admin POST /api/rankings/export streams text/csv with attachment header",
      `Status: ${superExportRes.status}, Content-Type: ${contentType}, Disposition: ${disposition}`
    );

    // 6. Authenticated Regular Admin POST /api/rankings/bulk-action -> 403 Forbidden
    const regAdminSession = await SessionService.createSession({
      id: REGULAR_ADMIN_ID,
      email: "admin@prefix4mock.com",
      role: "admin",
      is_super_admin: false,
    } as AuthenticatedUser);

    const regBulkRes = await fetch(`${baseUrl}/api/rankings/bulk-action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${regAdminSession.token}`,
      },
      body: JSON.stringify({ action: "verify", userIds: [targetCandidateId] }),
    });
    assert(
      regBulkRes.status === 403,
      "HTTP Route: Regular Admin POST /api/rankings/bulk-action receives 403 Forbidden",
      `Status code: ${regBulkRes.status}`
    );

  } finally {
    server.close();
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log("\n==========================================================================");
  console.log("PHASE 6 TEST EXECUTION SUMMARY");
  console.log("==========================================================================");
  const total = reports.length;
  const passed = reports.filter(r => r.passed).length;
  const failed = reports.filter(r => !r.passed).length;
  console.log(`TOTAL TESTS: ${total}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log(`PASS RATE: ${((passed / total) * 100).toFixed(1)}%`);
  console.log("==========================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase6BulkVerification()
  .catch(err => {
    console.error("Test runner error:", err);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect();
  });
