import { prisma } from "../config/prisma";
import { RankingsService } from "../services/rankings.service";

interface ReportItem {
  test: string;
  passed: boolean;
  details: string;
}

const reports: ReportItem[] = [];

function assert(condition: boolean, test: string, details: string) {
  reports.push({ test, passed: condition, details });
  console.log(`${condition ? "✅ PASS" : "❌ FAIL"}: ${test} - ${details}`);
}

async function runFinalPrismaIntegrationVerification() {
  console.log("==========================================================================");
  console.log("PREFIX4MOCK — FINAL PRISMA INTEGRATION & DATABASE CONSISTENCY VERIFICATION");
  console.log("==========================================================================\n");

  // 1. Verify Prisma Client candidate_admin_notes model availability
  console.log("--- 1. Testing Prisma Client Model & Queries ---");
  try {
    const count = await prisma.candidate_admin_notes.count();
    assert(typeof count === "number", "Prisma Client candidate_admin_notes.count()", `Total notes: ${count}`);
  } catch (err: any) {
    assert(false, "Prisma Client candidate_admin_notes.count()", `Error: ${err.message}`);
  }

  // 2. Query notes with relations to target user and admin author
  console.log("\n--- 2. Testing Prisma Model Relations with public_users ---");
  try {
    const noteWithRelations = await prisma.candidate_admin_notes.findFirst({
      include: {
        users_candidate_admin_notes_user_idTousers: {
          select: { id: true, email: true, account_status: true },
        },
        users_candidate_admin_notes_admin_idTousers: {
          select: { id: true, email: true },
        },
      },
    });

    assert(
      noteWithRelations !== null && Boolean(noteWithRelations.users_candidate_admin_notes_user_idTousers?.id),
      "Relation: candidate_admin_notes -> target candidate user",
      `Target User: ${noteWithRelations?.users_candidate_admin_notes_user_idTousers?.email} (${noteWithRelations?.users_candidate_admin_notes_user_idTousers?.account_status})`
    );

    assert(
      noteWithRelations !== null && Boolean(noteWithRelations.users_candidate_admin_notes_admin_idTousers?.id),
      "Relation: candidate_admin_notes -> admin author user",
      `Admin Author: ${noteWithRelations?.users_candidate_admin_notes_admin_idTousers?.email}`
    );
  } catch (err: any) {
    assert(false, "Relation query", `Error: ${err.message}`);
  }

  // 3. Query public_users with reverse relation to candidate_admin_notes
  console.log("\n--- 3. Testing Reverse Relation from public_users to candidate_admin_notes ---");
  try {
    const userWithNotes = await prisma.public_users.findFirst({
      where: {
        candidate_admin_notes_candidate_admin_notes_user_idTousers: {
          some: {},
        },
      },
      select: {
        id: true,
        email: true,
        candidate_admin_notes_candidate_admin_notes_user_idTousers: {
          take: 3,
          select: { id: true, note_type: true, content: true },
        },
      },
    });

    assert(
      userWithNotes !== null && (userWithNotes.candidate_admin_notes_candidate_admin_notes_user_idTousers?.length || 0) > 0,
      "Reverse Relation: public_users -> candidate_admin_notes_user_idTousers",
      `User ${userWithNotes?.email} has ${userWithNotes?.candidate_admin_notes_candidate_admin_notes_user_idTousers?.length} notes linked`
    );
  } catch (err: any) {
    assert(false, "Reverse relation query", `Error: ${err.message}`);
  }

  // 4. Verify RankingsService compatibility with updated Prisma Client
  console.log("\n--- 4. Testing RankingsService Operations with Prisma Client ---");
  const SUPER_ADMIN_ID = "f7167705-38e7-4c4e-ab0e-cba9441f55d6";
  const superAdminCaller = { id: SUPER_ADMIN_ID, email: "superadmin@prefix4mock.com", role: "admin" };

  try {
    // Test getNotes through service
    const targetUserId = "96533657-fc5a-46e6-953c-769b9e91270e";
    const notesResult = await RankingsService.getUserNotes(targetUserId, superAdminCaller as any);
    assert(
      notesResult.success && Array.isArray(notesResult.data),
      "RankingsService.getUserNotes execution",
      `Returned ${notesResult.data?.length} note items`
    );

    // Test getRankingsList compatibility
    const listResult = await RankingsService.getRankingsList(
      { role: "student", page: 1, limit: 5, sortBy: "rank", sortOrder: "ASC", search: "" },
      superAdminCaller as any
    );
    assert(
      listResult.rows.length > 0 && listResult.pagination?.total > 0,
      "RankingsService.getRankingsList execution",
      `Loaded ${listResult.rows.length} rows out of ${listResult.pagination?.total} total`
    );
  } catch (err: any) {
    assert(false, "Service execution", `Error: ${err.message}`);
  }

  // Summary
  console.log("\n==========================================================================");
  console.log("FINAL PRISMA INTEGRATION SUMMARY");
  console.log("==========================================================================");
  const total = reports.length;
  const passed = reports.filter(r => r.passed).length;
  const failed = reports.filter(r => !r.passed).length;
  console.log(`TOTAL TESTS: ${total}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log(`PASS RATE: ${((passed / total) * 100).toFixed(1)}%`);
  console.log("==========================================================================\n");

  if (failed > 0) process.exit(1);
}

runFinalPrismaIntegrationVerification()
  .catch(err => {
    console.error("Fatal error:", err);
    process.exit(1);
  })
  .finally(() => {
    prisma.$disconnect();
  });
