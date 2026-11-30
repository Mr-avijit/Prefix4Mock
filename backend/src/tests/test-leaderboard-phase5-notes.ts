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

async function runPhase5NotesVerification() {
  console.log("==========================================================================");
  console.log("PREFIX4MOCK — LEADERBOARD REMEDIATION PHASE 5 PERSISTENT NOTES TESTS");
  console.log("==========================================================================\n");

  const SUPER_ADMIN_ID = "f7167705-38e7-4c4e-ab0e-cba9441f55d6";
  const REGULAR_ADMIN_ID = "03d672b1-d678-4460-a512-a914aafbc054";
  const ANOTHER_ADMIN_ID = "00000000-0000-0000-0000-000000000001";
  const STUDENT_ID = "6ab783df-dead-44c2-8057-d589fa262df3";

  const superAdminCaller = { id: SUPER_ADMIN_ID, email: "superadmin@prefix4mock.com", role: "admin" };
  const regularAdminCaller = { id: REGULAR_ADMIN_ID, email: "admin@prefix4mock.com", role: "admin" };
  const anotherAdminCaller = { id: ANOTHER_ADMIN_ID, email: "other_admin@prefix4mock.com", role: "admin" };
  const studentCaller = { id: STUDENT_ID, email: "student@prefix4mock.com", role: "student" };

  // Fetch real target candidate
  const candidates = await prisma.$queryRaw<Array<{ user_id: string }>>`
    SELECT user_id FROM public.student_profiles LIMIT 1
  `;
  const targetCandidateId = candidates[0]?.user_id || "e0d5f841-687d-482f-bd90-c043eeb629f8";

  // --------------------------------------------------------------------------
  // TEST GROUP 1: Database Table Existence & Integrity
  // --------------------------------------------------------------------------
  console.log("--- 1. Testing Database Table Existence & Schema Parity ---");

  const tableCheck = await prisma.$queryRaw<Array<{ table_name: string }>>`
    SELECT table_name FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'candidate_admin_notes'
  `;
  assert(tableCheck.length > 0, "candidate_admin_notes table exists in PostgreSQL", "Table found in public schema");

  const columns = await prisma.$queryRaw<Array<{ column_name: string }>>`
    SELECT column_name FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'candidate_admin_notes'
  `;
  const colNames = columns.map(c => c.column_name);
  assert(colNames.includes("id"), "Table has 'id' column", "id exists");
  assert(colNames.includes("user_id"), "Table has 'user_id' foreign key column", "user_id exists");
  assert(colNames.includes("admin_id"), "Table has 'admin_id' foreign key column", "admin_id exists");
  assert(colNames.includes("note_type"), "Table has 'note_type' column", "note_type exists");
  assert(colNames.includes("content"), "Table has 'content' column", "content exists");
  assert(colNames.includes("created_at"), "Table has 'created_at' timestamp column", "created_at exists");
  assert(colNames.includes("updated_at"), "Table has 'updated_at' timestamp column", "updated_at exists");

  // --------------------------------------------------------------------------
  // TEST GROUP 2: Note Persistence Across Repeated Invocations
  // --------------------------------------------------------------------------
  console.log("\n--- 2. Testing Note Persistence & Database Storage ---");

  const testAdminNote = `Phase 5 Persistent Admin Note - ${Date.now()}`;
  const testExpertFeedback = `Phase 5 Verified Expert Feedback - ${Date.now()}`;

  const saveRes = await RankingsService.saveUserRankingsNotes(
    REGULAR_ADMIN_ID,
    targetCandidateId,
    testAdminNote,
    testExpertFeedback,
    regularAdminCaller
  );
  assert(saveRes.success === true, "saveUserRankingsNotes succeeds for authenticated admin", "Saved successfully");

  // Verify directly in PostgreSQL
  const dbRows = await prisma.$queryRaw<Array<{ id: string; note_type: string; content: string }>>`
    SELECT id, note_type, content FROM public.candidate_admin_notes 
    WHERE user_id = ${targetCandidateId}::uuid
    ORDER BY created_at DESC
  `;
  const adminRow = dbRows.find(r => r.note_type === "admin_note");
  const expertRow = dbRows.find(r => r.note_type === "expert_feedback");

  assert(adminRow !== undefined && adminRow.content === testAdminNote, "Admin note persisted directly in PostgreSQL", `Stored: "${adminRow?.content}"`);
  assert(expertRow !== undefined && expertRow.content === testExpertFeedback, "Expert feedback persisted directly in PostgreSQL", `Stored: "${expertRow?.content}"`);

  // Verify retrieval via getUserRankingsAnalytics
  const analyticsRes = await RankingsService.getUserRankingsAnalytics(targetCandidateId, "student", regularAdminCaller);
  assert(analyticsRes.success === true && analyticsRes.data?.admin_notes === testAdminNote, "getUserRankingsAnalytics returns persisted admin note", `Value: "${analyticsRes.data?.admin_notes}"`);
  assert(analyticsRes.success === true && analyticsRes.data?.expert_feedback === testExpertFeedback, "getUserRankingsAnalytics returns persisted expert feedback", `Value: "${analyticsRes.data?.expert_feedback}"`);
  assert(Array.isArray(analyticsRes.data?.notes_history) && analyticsRes.data!.notes_history!.length >= 2, "getUserRankingsAnalytics returns notes_history timeline", `Count: ${analyticsRes.data?.notes_history?.length}`);

  // Repeated retrieval ensures survival across stateless requests
  const repeatedRes = await RankingsService.getUserNotes(targetCandidateId, regularAdminCaller);
  assert(repeatedRes.success === true && repeatedRes.data.length >= 2, "getUserNotes survives repeated retrieval without RAM dependency", `Count: ${repeatedRes.data.length}`);

  // --------------------------------------------------------------------------
  // TEST GROUP 3: Individual Note CRUD Operations
  // --------------------------------------------------------------------------
  console.log("\n--- 3. Testing Individual Note CRUD Operations ---");

  // Create single note
  const uniqueContent = `Observation note created at ${Date.now()}`;
  const createRes = await RankingsService.createNote(
    targetCandidateId,
    REGULAR_ADMIN_ID,
    uniqueContent,
    "admin_note",
    regularAdminCaller
  );
  assert(createRes.success === true && !!createRes.data?.id, "createNote creates individual note with UUID", `Note ID: ${createRes.data?.id}`);
  const createdNoteId = createRes.data?.id!;

  // Verify created note exists in DB
  const verifyCreated = await prisma.$queryRaw<Array<{ id: string; content: string }>>`
    SELECT id, content FROM public.candidate_admin_notes WHERE id = ${createdNoteId}::uuid
  `;
  assert(verifyCreated.length === 1 && verifyCreated[0].content === uniqueContent, "Created note confirmed in PostgreSQL disk storage", "Record verified");

  // Update note
  const updatedContent = `Updated note content at ${Date.now()}`;
  const updateRes = await RankingsService.updateNote(createdNoteId, updatedContent, regularAdminCaller);
  assert(updateRes.success === true && updateRes.data?.content === updatedContent, "updateNote updates note content successfully", `Updated: "${updateRes.data?.content}"`);

  // Verify update in DB
  const verifyUpdated = await prisma.$queryRaw<Array<{ content: string; updated_at: Date; created_at: Date }>>`
    SELECT content, updated_at, created_at FROM public.candidate_admin_notes WHERE id = ${createdNoteId}::uuid
  `;
  assert(verifyUpdated[0]?.content === updatedContent, "Updated note content persisted in PostgreSQL", "DB matches update");

  // Delete note
  const deleteRes = await RankingsService.deleteNote(createdNoteId, regularAdminCaller);
  assert(deleteRes.success === true, "deleteNote removes note successfully", "Deleted successfully");

  // Verify deletion in DB
  const verifyDeleted = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM public.candidate_admin_notes WHERE id = ${createdNoteId}::uuid
  `;
  assert(verifyDeleted.length === 0, "Deleted note no longer exists in PostgreSQL", "Row removed completely");

  // --------------------------------------------------------------------------
  // TEST GROUP 4: Authorization, Ownership & PII Protection
  // --------------------------------------------------------------------------
  console.log("\n--- 4. Testing Authorization, Ownership & PII Protection ---");

  // Unauthenticated requests rejected
  const unauthSave = await RankingsService.saveUserRankingsNotes(REGULAR_ADMIN_ID, targetCandidateId, "Test", "", undefined);
  assert(!unauthSave.success, "Unauthenticated saveUserRankingsNotes is rejected", `Error: ${unauthSave.error}`);

  const unauthGet = await RankingsService.getUserNotes(targetCandidateId, undefined);
  assert(!unauthGet.success, "Unauthenticated getUserNotes is rejected", `Error: ${unauthGet.error}`);

  const unauthCreate = await RankingsService.createNote(targetCandidateId, REGULAR_ADMIN_ID, "Test", "admin_note", undefined);
  assert(!unauthCreate.success, "Unauthenticated createNote is rejected", `Error: ${unauthCreate.error}`);

  const unauthUpdate = await RankingsService.updateNote(adminRow!.id, "Test", undefined);
  assert(!unauthUpdate.success, "Unauthenticated updateNote is rejected", `Error: ${unauthUpdate.error}`);

  const unauthDelete = await RankingsService.deleteNote(adminRow!.id, undefined);
  assert(!unauthDelete.success, "Unauthenticated deleteNote is rejected", `Error: ${unauthDelete.error}`);

  // Non-admin student rejected
  const studentSave = await RankingsService.saveUserRankingsNotes(STUDENT_ID, targetCandidateId, "Test", "", studentCaller as any);
  assert(!studentSave.success, "Student cannot save candidate notes", `Error: ${studentSave.error}`);

  const studentGet = await RankingsService.getUserNotes(targetCandidateId, studentCaller as any);
  assert(!studentGet.success, "Student cannot read candidate notes", `Error: ${studentGet.error}`);

  // Caller cannot spoof another admin's identity
  const spoofedSave = await RankingsService.saveUserRankingsNotes(SUPER_ADMIN_ID, targetCandidateId, "Test", "", regularAdminCaller);
  assert(!spoofedSave.success, "Admin cannot spoof another admin ID in save", `Error: ${spoofedSave.error}`);

  const spoofedCreate = await RankingsService.createNote(targetCandidateId, SUPER_ADMIN_ID, "Test", "admin_note", regularAdminCaller);
  assert(!spoofedCreate.success, "Admin cannot spoof another admin ID in create", `Error: ${spoofedCreate.error}`);

  // Ownership enforcement: Admin B cannot edit Admin A's note
  const foreignUpdate = await RankingsService.updateNote(adminRow!.id, "Malicious edit", anotherAdminCaller);
  assert(!foreignUpdate.success && foreignUpdate.error?.includes("Forbidden"), "Admin cannot edit note authored by another admin", `Error: ${foreignUpdate.error}`);

  // Ownership enforcement: Admin B cannot delete Admin A's note
  const foreignDelete = await RankingsService.deleteNote(adminRow!.id, anotherAdminCaller);
  assert(!foreignDelete.success && foreignDelete.error?.includes("Forbidden"), "Admin cannot delete note authored by another admin", `Error: ${foreignDelete.error}`);

  // Super Admin privilege: Super Admin CAN edit any note
  const superUpdate = await RankingsService.updateNote(adminRow!.id, "SuperAdmin verified edit", superAdminCaller);
  assert(superUpdate.success === true, "Super Admin can update any candidate note", "SuperAdmin edit allowed");

  // PII masking in notes history: Regular Admin receives masked email
  const regularNotesView = await RankingsService.getUserNotes(targetCandidateId, regularAdminCaller);
  const authorEmailRegular = regularNotesView.data[0]?.admin_email;
  assert(authorEmailRegular.includes("*"), "Regular Admin receives masked author email in notes history", `Masked: ${authorEmailRegular}`);

  // PII unmasking: Super Admin receives unmasked cleartext email
  const superNotesView = await RankingsService.getUserNotes(targetCandidateId, superAdminCaller);
  const authorEmailSuper = superNotesView.data[0]?.admin_email;
  assert(!authorEmailSuper.includes("*") && authorEmailSuper.includes("@"), "Super Admin receives cleartext author email in notes history", `Unmasked: ${authorEmailSuper}`);

  // --------------------------------------------------------------------------
  // TEST GROUP 5: Input Validation & Edge Cases
  // --------------------------------------------------------------------------
  console.log("\n--- 5. Testing Input Validation & Edge Cases ---");

  const emptyNote = await RankingsService.createNote(targetCandidateId, REGULAR_ADMIN_ID, "", "admin_note", regularAdminCaller);
  assert(!emptyNote.success, "Empty note content is rejected", `Error: ${emptyNote.error}`);

  const whitespaceNote = await RankingsService.createNote(targetCandidateId, REGULAR_ADMIN_ID, "    \n   ", "admin_note", regularAdminCaller);
  assert(!whitespaceNote.success, "Whitespace-only note content is rejected", `Error: ${whitespaceNote.error}`);

  const longContent = "A".repeat(5001);
  const excessiveNote = await RankingsService.createNote(targetCandidateId, REGULAR_ADMIN_ID, longContent, "admin_note", regularAdminCaller);
  assert(!excessiveNote.success, "Note content exceeding 5000 characters is rejected", `Error: ${excessiveNote.error}`);

  const invalidUserNote = await RankingsService.createNote("00000000-0000-0000-0000-000000000999", REGULAR_ADMIN_ID, "Valid text", "admin_note", regularAdminCaller);
  assert(!invalidUserNote.success, "Note for non-existent target candidate is rejected", `Error: ${invalidUserNote.error}`);

  const badUuidNote = await RankingsService.createNote("invalid-uuid-string", REGULAR_ADMIN_ID, "Valid text", "admin_note", regularAdminCaller);
  assert(!badUuidNote.success, "Invalid UUID format is safely rejected", `Error: ${badUuidNote.error}`);

  // --------------------------------------------------------------------------
  // TEST GROUP 6: Express HTTP Route Protection
  // --------------------------------------------------------------------------
  console.log("\n--- 6. Testing Express Route Protection & HTTP Middleware ---");

  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 6.1: Unauthenticated HTTP calls return 401
    const resGetNoAuth = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/notes`);
    assert(resGetNoAuth.status === 401, "GET /api/rankings/user/:id/notes without token returns 401", `Status: ${resGetNoAuth.status}`);

    const resPostNoAuth = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "Test" }),
    });
    assert(resPostNoAuth.status === 401, "POST /api/rankings/user/:id/notes without token returns 401", `Status: ${resPostNoAuth.status}`);

    const resPatchNoAuth = await fetch(`${baseUrl}/api/rankings/notes/${adminRow!.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "Test" }),
    });
    assert(resPatchNoAuth.status === 401, "PATCH /api/rankings/notes/:id without token returns 401", `Status: ${resPatchNoAuth.status}`);

    const resDeleteNoAuth = await fetch(`${baseUrl}/api/rankings/notes/${adminRow!.id}`, {
      method: "DELETE",
    });
    assert(resDeleteNoAuth.status === 401, "DELETE /api/rankings/notes/:id without token returns 401", `Status: ${resDeleteNoAuth.status}`);

    // 6.2: Student token returns 403 Forbidden
    const studentUserObj: AuthenticatedUser = {
      id: STUDENT_ID,
      email: "student@test.com",
      role: "student",
      accountStatus: "active",
      onboardingCompleted: true,
    };
    const studentSession = await SessionService.createSession(studentUserObj);

    const resStudentGet = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/notes`, {
      headers: { Authorization: `Bearer ${studentSession.accessToken}` },
    });
    assert(resStudentGet.status === 403, "GET /api/rankings/user/:id/notes with Student token returns 403 Forbidden", `Status: ${resStudentGet.status}`);

    // 6.3: Regular Admin token returns 200 OK
    const adminUserObj: AuthenticatedUser = {
      id: REGULAR_ADMIN_ID,
      email: "admin@test.com",
      role: "admin",
      accountStatus: "active",
      onboardingCompleted: true,
    };
    const adminSession = await SessionService.createSession(adminUserObj);

    const resAdminGet = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/notes`, {
      headers: { Authorization: `Bearer ${adminSession.accessToken}` },
    });
    assert(resAdminGet.status === 200, "GET /api/rankings/user/:id/notes with Admin token returns 200 OK", `Status: ${resAdminGet.status}`);
    const adminNotesData: any = await resAdminGet.json();
    assert(adminNotesData.success === true && Array.isArray(adminNotesData.data), "HTTP response returns structured notes array", `Found ${adminNotesData.data?.length} notes`);

    // HTTP POST create note
    const httpNoteText = `HTTP created note ${Date.now()}`;
    const resAdminCreate = await fetch(`${baseUrl}/api/rankings/user/${targetCandidateId}/notes`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminSession.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content: httpNoteText, noteType: "admin_note" }),
    });
    assert(resAdminCreate.status === 200, "POST /api/rankings/user/:id/notes with Admin token returns 200 OK", `Status: ${resAdminCreate.status}`);
    const httpCreatedJson: any = await resAdminCreate.json();
    const httpCreatedId = httpCreatedJson.data?.id;

    // HTTP PATCH update note
    const resAdminUpdate = await fetch(`${baseUrl}/api/rankings/notes/${httpCreatedId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${adminSession.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content: "HTTP updated note" }),
    });
    assert(resAdminUpdate.status === 200, "PATCH /api/rankings/notes/:id with Admin token returns 200 OK", `Status: ${resAdminUpdate.status}`);

    // HTTP DELETE note
    const resAdminDelete = await fetch(`${baseUrl}/api/rankings/notes/${httpCreatedId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${adminSession.accessToken}`,
      },
    });
    assert(resAdminDelete.status === 200, "DELETE /api/rankings/notes/:id with Admin token returns 200 OK", `Status: ${resAdminDelete.status}`);

  } finally {
    server.close();
  }

  // --------------------------------------------------------------------------
  // SUMMARY
  // --------------------------------------------------------------------------
  console.log("\n===============================================================");
  console.log("PHASE 5 PERSISTENT NOTES VERIFICATION SUMMARY");
  console.log("===============================================================");
  const total = reports.length;
  const passed = reports.filter((r) => r.passed).length;
  const failed = reports.filter((r) => !r.passed).length;
  console.log(`Total Tests Run: ${total}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.error(`\n❌ ${failed} TEST(S) FAILED!`);
    process.exit(1);
  } else {
    console.log(`\n🎉 ALL ${passed} PHASE 5 TESTS PASSED PERFECTLY!\n`);
    process.exit(0);
  }
}

runPhase5NotesVerification().catch((err) => {
  console.error("Fatal Test Runner Error:", err);
  process.exit(1);
});
