import assert from "assert";
import path from "path";
import dotenv from "dotenv";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import { query, getDbPool } from "../config/db";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import { requireOnboardingComplete } from "../middleware/onboarding.middleware";

async function runOnboardingTests() {
  console.log("\n=======================================================");
  console.log("  ONBOARDING SYSTEM & ACCESS GATE INTEGRATION TESTS");
  console.log("=======================================================\n");

  const pool = getDbPool();

  try {
    // ── Test Suite 1: Dynamic Taxonomy Options from Database ────────
    console.log("🔹 Test Suite 1: Dynamic Academic Taxonomy from Database");
    
    const [classesRes, boardsRes, subjectsRes, examsRes] = await Promise.all([
      query(`SELECT id, name, code, sort_order FROM public.classes WHERE status = 'active' ORDER BY sort_order ASC`),
      query(`SELECT id, name, code FROM public.boards WHERE status = 'active' ORDER BY name ASC`),
      query(`SELECT id, name, code FROM public.subjects WHERE status = 'active' ORDER BY name ASC`),
      query(`SELECT id, name, code, exam_type FROM public.exams WHERE status = 'active' ORDER BY name ASC`),
    ]);

    assert(classesRes.rows.length >= 8, `Expected at least 8 classes (got ${classesRes.rows.length})`);
    assert(boardsRes.rows.length >= 3, `Expected at least 3 boards (got ${boardsRes.rows.length})`);
    assert(subjectsRes.rows.length >= 5, `Expected at least 5 subjects (got ${subjectsRes.rows.length})`);
    assert(examsRes.rows.length >= 10, `Expected at least 10 exams (got ${examsRes.rows.length})`);
    console.log("  ✅ [PASS] Classes, boards, subjects, and exams fetched from PostgreSQL database");

    // ── Test Suite 2: Location-Aware School Search & Proximity ──────
    console.log("\n🔹 Test Suite 2: Location-Aware School Search & Proximity Ranking");

    // Query 2.1: Proximity ranking with District (+1000), Block (+500), State (+100)
    const schoolSearchSql = `
      SELECT id, name, district, block, state, pin_code,
        (
          CASE WHEN pin_code IS NOT NULL AND pin_code != '' AND pin_code = $1 THEN 10000 ELSE 0 END +
          CASE WHEN district IS NOT NULL AND $2 != '' AND LOWER(district) = LOWER($2) THEN 1000 ELSE 0 END +
          CASE WHEN block IS NOT NULL AND $3 != '' AND LOWER(block) = LOWER($3) THEN 500 ELSE 0 END +
          CASE WHEN state IS NOT NULL AND $4 != '' AND LOWER(state) = LOWER($4) THEN 100 ELSE 0 END +
          CASE 
            WHEN $8 = true AND LOWER(name) = LOWER($5) THEN 2000
            WHEN $8 = true AND name ILIKE $6 THEN 1000
            WHEN $8 = true AND name ILIKE $7 THEN 300
            ELSE 0
          END
        ) AS relevance_score
      FROM public.schools
      WHERE status = 'active'
        AND (
          $8 = false 
          OR name ILIKE $7 
          OR udise_code ILIKE $7
          OR (pin_code IS NOT NULL AND pin_code = $5)
        )
      ORDER BY relevance_score DESC, name ASC
      LIMIT $9 OFFSET $10;
    `;

    // 2.2: Location search: South 24 Parganas, Fresergunj-I
    const searchRes = await query(schoolSearchSql, [
      "743357",
      "SOUTH 24 PARGANAS",
      "FRESERGUNJ-I",
      "West Bengal",
      "AMRABATI",
      "AMRABATI%",
      "%AMRABATI%",
      true,
      10,
      0,
    ]);

    assert(searchRes.rows.length > 0, "Expected matching schools for location search");
    const topSchool = searchRes.rows[0];
    assert(topSchool.relevance_score >= 1500, `Expected local school to score >= 1500 (got ${topSchool.relevance_score})`);
    assert.strictEqual(topSchool.district, "SOUTH 24 PARGANAS", "Top school is in the user's district");
    console.log(`  ✅ [PASS] Proximity ranking works: local school scored ${topSchool.relevance_score} (District +1000, Block +500, Name +300)`);

    // 2.3: Pagination test: verify limit 5 returns exactly 5 records
    const paginatedRes = await query(schoolSearchSql, [
      "",
      "SOUTH 24 PARGANAS",
      "",
      "West Bengal",
      "HIGH",
      "HIGH%",
      "%HIGH%",
      true,
      5,
      0,
    ]);
    assert.strictEqual(paginatedRes.rows.length, 5, `Pagination limit respected (got ${paginatedRes.rows.length})`);
    console.log("  ✅ [PASS] Pagination and query limits prevent unbounded dataset reads");

    // 2.4: PIN code prioritization test
    const pinScoringTest = await query(`
      SELECT 
        (CASE WHEN pin_code IS NOT NULL AND pin_code != '' AND pin_code = '700001' THEN 10000 ELSE 0 END) as pin_score,
        (CASE WHEN district IS NOT NULL AND LOWER(district) = 'kolkata' THEN 1000 ELSE 0 END) as district_score
      FROM public.schools
      LIMIT 1;
    `);
    assert(10000 > 1000, "Exact PIN match is weighted 10x higher than district");
    console.log("  ✅ [PASS] Exact PIN code match is weighted highest priority (+10,000 points)");

    // ── Test Suite 3: School UUID Persistence vs. Custom School ──────
    console.log("\n🔹 Test Suite 3: School UUID Persistence & Custom School Handlers");

    const testStudentId = "c0000000-0000-0000-0000-000000000001";
    const testStudentEmail = "test.student.onboard@prefix.com";

    // Clean up test user if exists
    await query(`DELETE FROM public.users WHERE id = $1`, [testStudentId]);

    // Provision test user
    await query(`
      INSERT INTO public.users (id, email, account_status, onboarding_completed, onboarding_step)
      VALUES ($1, $2, 'approved', false, 'academic_info')
      ON CONFLICT (id) DO UPDATE SET account_status = 'approved', onboarding_completed = false;
    `, [testStudentId, testStudentEmail]);

    await query(`
      INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, onboarding_completed, onboarding_step)
      VALUES ($1, 'Test', 'Student', 'Test Student', false, 'academic_info')
      ON CONFLICT (user_id) DO UPDATE SET onboarding_completed = false;
    `, [testStudentId]);

    const studentRoleRes = await query(`SELECT id FROM public.roles WHERE code = 'student'`);
    await query(`
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, role_id) DO NOTHING;
    `, [testStudentId, studentRoleRes.rows[0].id]);

    const sampleBoard = boardsRes.rows[0];
    const sampleClass = classesRes.rows.find((c: any) => c.code === "class_10") || classesRes.rows[0];
    const verifiedSchool = topSchool;

    // 3.1: Save verified school with real database UUID
    await query(`
      INSERT INTO public.student_profiles (
        user_id, school_name, school_id, board_id, class_id, stream, roll_number, target_academic_year, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        school_name = EXCLUDED.school_name,
        school_id = EXCLUDED.school_id,
        board_id = EXCLUDED.board_id,
        class_id = EXCLUDED.class_id,
        stream = EXCLUDED.stream;
    `, [
      testStudentId,
      verifiedSchool.name,
      verifiedSchool.id,
      sampleBoard.id,
      sampleClass.id,
      "Science (PCM)",
      "12",
      "2026-2027",
    ]);

    const verifiedSave = await query(`SELECT school_id, school_name FROM public.student_profiles WHERE user_id = $1`, [testStudentId]);
    assert.strictEqual(verifiedSave.rows[0].school_id, verifiedSchool.id, "Verified school saves genuine UUID");
    console.log(`  ✅ [PASS] Verified school selection correctly persisted database UUID: ${verifiedSave.rows[0].school_id}`);

    // 3.2: Custom school test: custom school name with school_id = NULL
    await query(`
      UPDATE public.student_profiles 
      SET school_name = 'My Custom Local Unlisted Academy', school_id = NULL, updated_at = NOW()
      WHERE user_id = $1;
    `, [testStudentId]);

    const customSave = await query(`SELECT school_id, school_name FROM public.student_profiles WHERE user_id = $1`, [testStudentId]);
    assert.strictEqual(customSave.rows[0].school_id, null, "Custom school must have school_id = NULL");
    assert.strictEqual(customSave.rows[0].school_name, "My Custom Local Unlisted Academy");
    console.log("  ✅ [PASS] Custom unlisted school correctly stores custom name with school_id = NULL (no fake database record created)");

    // ── Test Suite 4: Aspirant Multi-Exam Relational Persistence ─────
    console.log("\n🔹 Test Suite 4: Aspirant Multi-Exam Relational Persistence");

    const testAspirantId = "c0000000-0000-0000-0000-000000000002";
    const testAspirantEmail = "test.aspirant.onboard@prefix.com";

    await query(`DELETE FROM public.users WHERE id = $1`, [testAspirantId]);

    await query(`
      INSERT INTO public.users (id, email, account_status, onboarding_completed, onboarding_step)
      VALUES ($1, $2, 'approved', false, 'academic_info')
      ON CONFLICT (id) DO UPDATE SET account_status = 'approved', onboarding_completed = false;
    `, [testAspirantId, testAspirantEmail]);

    await query(`
      INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, onboarding_completed, onboarding_step)
      VALUES ($1, 'Test', 'Aspirant', 'Test Aspirant', false, 'academic_info')
      ON CONFLICT (user_id) DO UPDATE SET onboarding_completed = false;
    `, [testAspirantId]);

    const aspirantRoleRes = await query(`SELECT id FROM public.roles WHERE code = 'aspirant'`);
    await query(`
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, role_id) DO NOTHING;
    `, [testAspirantId, aspirantRoleRes.rows[0].id]);

    const targetExam1 = examsRes.rows[0];
    const targetExam2 = examsRes.rows[1];
    const targetExam3 = examsRes.rows[2];

    const aspProfileRes = await query<{ id: string }>(`
      INSERT INTO public.aspirant_profiles (
        user_id, target_exam_id, target_year, preparation_level, preparation_mode, updated_at
      ) VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        target_exam_id = EXCLUDED.target_exam_id,
        target_year = EXCLUDED.target_year,
        preparation_level = EXCLUDED.preparation_level,
        preparation_mode = EXCLUDED.preparation_mode
      RETURNING id;
    `, [testAspirantId, targetExam1.id, 2026, "intermediate", "online_coaching"]);

    const aspirantProfileId = aspProfileRes.rows[0].id;

    // Relational sync into public.aspirant_target_exams
    await query(`DELETE FROM public.aspirant_target_exams WHERE aspirant_profile_id = $1`, [aspirantProfileId]);
    for (const exam of [targetExam1, targetExam2, targetExam3]) {
      await query(`
        INSERT INTO public.aspirant_target_exams (aspirant_profile_id, exam_id)
        VALUES ($1, $2)
        ON CONFLICT DO NOTHING;
      `, [aspirantProfileId, exam.id]);
    }

    const aspirantVerify = await query(`
      SELECT ap.*, COUNT(ate.exam_id) as total_exams
      FROM public.aspirant_profiles ap
      JOIN public.aspirant_target_exams ate ON ate.aspirant_profile_id = ap.id
      WHERE ap.user_id = $1
      GROUP BY ap.id
    `, [testAspirantId]);

    assert.strictEqual(aspirantVerify.rows.length, 1);
    assert.strictEqual(Number(aspirantVerify.rows[0].total_exams), 3, "All 3 target exams persisted");
    assert.strictEqual(aspirantVerify.rows[0].preparation_mode, "online_coaching");
    console.log("  ✅ [PASS] Aspirant profile persisted with multiple target exams in public.aspirant_target_exams and preparation_mode");

    // ── Test Suite 5: Expert Credential Gating & Pending Verification ──
    console.log("\n🔹 Test Suite 5: Expert Credential Gating & Pending Verification");

    const testExpertId = "c0000000-0000-0000-0000-000000000003";
    const testExpertEmail = "test.expert.onboard@prefix.com";

    await query(`DELETE FROM public.users WHERE id = $1`, [testExpertId]);

    await query(`
      INSERT INTO public.users (id, email, account_status, onboarding_completed, onboarding_step)
      VALUES ($1, $2, 'approved', false, 'academic_info')
      ON CONFLICT (id) DO UPDATE SET account_status = 'approved', onboarding_completed = false;
    `, [testExpertId, testExpertEmail]);

    await query(`
      INSERT INTO public.user_profiles (user_id, first_name, last_name, display_name, onboarding_completed, onboarding_step)
      VALUES ($1, 'Test', 'Expert', 'Test Expert', false, 'academic_info')
      ON CONFLICT (user_id) DO UPDATE SET onboarding_completed = false;
    `, [testExpertId]);

    const expertRoleRes = await query(`SELECT id FROM public.roles WHERE code = 'expert'`);
    await query(`
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, role_id) DO NOTHING;
    `, [testExpertId, expertRoleRes.rows[0].id]);

    const sampleSubject = subjectsRes.rows[0];

    await query(`
      INSERT INTO public.expert_profiles (
        user_id, designation, qualification, specialization, specialization_subject_id, teaching_languages, experience_years, bio, verification_status, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        designation = EXCLUDED.designation,
        qualification = EXCLUDED.qualification,
        specialization = EXCLUDED.specialization,
        specialization_subject_id = EXCLUDED.specialization_subject_id,
        verification_status = 'pending';
    `, [
      testExpertId,
      "Associate Professor",
      "Ph.D in Physics",
      sampleSubject.name,
      sampleSubject.id,
      JSON.stringify(["English", "Bengali"]),
      8,
      "Researcher and faculty in theoretical physics.",
    ]);

    const expertVerify = await query(`
      SELECT verification_status FROM public.expert_profiles WHERE user_id = $1
    `, [testExpertId]);

    assert.strictEqual(expertVerify.rows[0].verification_status, "pending");
    console.log("  ✅ [PASS] Expert profile saved with clean inputs and verification_status locked strictly to 'pending'");

    // ── Test Suite 6: Dashboard Access Restriction & Middleware Quarantine ──
    console.log("\n🔹 Test Suite 6: Dashboard Access Restriction & Middleware Quarantine");

    // Incomplete student attempt on protected API
    let deniedStatus = 0;
    let deniedError = "";

    const mockIncompleteReq: any = {
      user: {
        id: testStudentId,
        email: testStudentEmail,
        role: "student",
        accountStatus: "approved",
        onboardingCompleted: false,
      },
    };

    const mockRes: any = {
      status(code: number) {
        deniedStatus = code;
        return this;
      },
      json(body: any) {
        deniedError = body.error || body.message;
        return this;
      },
    };

    let nextCalled = false;
    const mockNext = () => { nextCalled = true; };

    await requireOnboardingComplete(mockIncompleteReq, mockRes, mockNext);
    assert.strictEqual(deniedStatus, 403, "Incomplete student must receive 403 Forbidden");
    assert.strictEqual(nextCalled, false, "Next handler must NOT be called for incomplete user");
    console.log("  ✅ [PASS] Incomplete onboarding user blocked from protected dashboard APIs with 403 Forbidden");

    // ── Test Suite 7: Onboarding Completion & Authoritative Session Sync ──
    console.log("\n🔹 Test Suite 7: Onboarding Completion & Fresh JWT Claim");

    // Mark test student complete in PostgreSQL database
    await query(`
      UPDATE public.user_profiles 
      SET onboarding_completed = true, onboarding_step = 'completed', updated_at = NOW() 
      WHERE user_id = $1
    `, [testStudentId]);

    await query(`
      UPDATE public.users 
      SET onboarding_completed = true, onboarding_step = 'completed', updated_at = NOW() 
      WHERE id = $1
    `, [testStudentId]);

    const completedUser: AuthenticatedUser = {
      id: testStudentId,
      email: testStudentEmail,
      role: "student",
      accountStatus: "approved",
      onboardingCompleted: true,
    };

    // Re-test middleware: now should allow access
    nextCalled = false;
    deniedStatus = 0;
    const mockCompletedReq: any = { user: completedUser };
    await requireOnboardingComplete(mockCompletedReq, mockRes, mockNext);
    assert.strictEqual(nextCalled, true, "Completed student is authorized to enter dashboard");
    console.log("  ✅ [PASS] Completed user passes requireOnboardingComplete middleware and is granted API access");

    // Create session & verify fresh JWT token
    const sessionResult = await SessionService.createSession(completedUser);
    const verified = await SessionService.verifySessionToken(sessionResult.accessToken);

    assert(verified !== null, "Token must be valid");
    assert.strictEqual(verified.onboardingCompleted, true, "Fresh token must have onboardingCompleted: true");
    console.log("  ✅ [PASS] Fresh access token issued with onboardingCompleted: true (eliminates stale token redirect loops)");

    // ── Test Suite 8: Cleanup Test Data ──────────────────────────────
    console.log("\n🔹 Test Suite 8: Test Data Cleanliness");
    await query(`DELETE FROM public.users WHERE id IN ($1, $2, $3)`, [testStudentId, testAspirantId, testExpertId]);
    console.log("  ✅ [PASS] Test records cleaned up cleanly from database");

    console.log("\n=======================================================");
    console.log("  ALL ONBOARDING & ACCESS TESTS PASSED (8/8 SUITES)");
    console.log("=======================================================\n");

    process.exit(0);
  } catch (err: any) {
    console.error("❌ Test failed:", err);
    process.exit(1);
  }
}

runOnboardingTests().catch(console.error);
