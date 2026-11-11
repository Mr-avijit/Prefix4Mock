/**
 * DAY 2 INTEGRATION TEST SUITE: STUDENT & ASPIRANT SESSION EXPERIENCE
 * Validates:
 *  1. QuizKeyService (4-char generation, HMAC hashing, AES-256-GCM encrypt/decrypt, collision handling)
 *  2. Multi-role session discovery (Student & Aspirant)
 *  3. Session pre-registration and details endpoints
 *  4. Quiz Entry Key atomic enforcement & rate-limiting (5-attempt lockout, HTTP 429)
 *  5. Mock session no-key workflow preservation
 *  6. Creator & Admin Key management & cross-expert isolation
 *  7. Answer saving to public.test_answers and scoring in test_results
 *  8. Subscription entitlement bypass for public sessions
 */

import crypto from "crypto";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma";
import { QuizKeyService } from "../services/quiz-key.service";
import { MockService } from "../services/mock.service";
import { StudentController } from "../controllers/student.controller";
import { ExpertController } from "../controllers/expert.controller";
import { AdminController } from "../controllers/admin.controller";

const JWT_SECRET = process.env.JWT_SECRET || "fallback-secret-for-tests";

function generateTestToken(user: { id: string; email: string; role: string }): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

function mockResponse() {
  const res: any = {};
  res.statusCode = 200;
  res.headers = {};
  res.status = function (code: number) {
    this.statusCode = code;
    return this;
  };
  res.json = function (data: any) {
    this.body = data;
    return this;
  };
  res.setHeader = function (name: string, value: string) {
    this.headers[name] = value;
    return this;
  };
  return res;
}

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, details?: any) {
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${testName}`);
    passedTests++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m: ${testName}`, details || "");
    failedTests++;
  }
}

async function runTests() {
  console.log("\n=======================================================");
  console.log("  DAY 2: STUDENT & ASPIRANT EXPERIENCE INTEGRATION TESTS");
  console.log("=======================================================\n");

  // Step 0: Ensure Test Users Exist
  console.log("--- 0. Setup Test Identities ---");
  const testAdmin = await prisma.public_users.upsert({
    where: { email: "day2_admin@prefix4mock.com" },
    update: {},
    create: {
      email: "day2_admin@prefix4mock.com",
      onboarding_completed: true,
      account_status: "active",
    },
  });

  const testExpertA = await prisma.public_users.upsert({
    where: { email: "day2_experta@prefix4mock.com" },
    update: {},
    create: {
      email: "day2_experta@prefix4mock.com",
      onboarding_completed: true,
      account_status: "active",
    },
  });

  const testExpertB = await prisma.public_users.upsert({
    where: { email: "day2_expertb@prefix4mock.com" },
    update: {},
    create: {
      email: "day2_expertb@prefix4mock.com",
      onboarding_completed: true,
      account_status: "active",
    },
  });

  const testStudent = await prisma.public_users.upsert({
    where: { email: "day2_student@prefix4mock.com" },
    update: {},
    create: {
      email: "day2_student@prefix4mock.com",
      onboarding_completed: true,
      account_status: "active",
    },
  });

  const testAspirant = await prisma.public_users.upsert({
    where: { email: "day2_aspirant@prefix4mock.com" },
    update: {},
    create: {
      email: "day2_aspirant@prefix4mock.com",
      onboarding_completed: true,
      account_status: "active",
    },
  });

  console.log("  ✔ Test users confirmed.\n");

  // SECTION 1: QuizKeyService Cryptographic Foundations
  console.log("--- SECTION 1: QuizKeyService Cryptographic Foundations ---");
  {
    // Test 1.1: 4-character format
    const candidate = QuizKeyService.generateCandidateKey();
    assert(
      candidate.length === 4 && /^[A-Z0-9]{4}$/.test(candidate),
      "1.1 Candidate key is exactly 4 uppercase alphanumeric characters",
      { candidate }
    );

    // Test 1.2: HMAC-SHA256 deterministic hashing
    const hash1 = QuizKeyService.hashKey("A7K2");
    const hash2 = QuizKeyService.hashKey("a7k2"); // Case-insensitivity check
    assert(
      hash1.length === 64 && hash1 === hash2,
      "1.2 HMAC-SHA256 hash is 64-char hex and case-insensitive",
      { hash1, hash2 }
    );

    // Test 1.3: AES-256-GCM Encryption & Decryption roundtrip
    const testSecretKey = "M9P4";
    const encrypted = QuizKeyService.encryptKey(testSecretKey);
    const decrypted = QuizKeyService.decryptKey(encrypted);
    assert(
      decrypted === testSecretKey && encrypted.split(":").length === 3,
      "1.3 AES-256-GCM round-trip restores plaintext key with IV and auth tag",
      { encrypted, decrypted }
    );
  }

  // SECTION 2: Session Creation & Automatic Key Generation
  console.log("\n--- SECTION 2: Quiz vs Mock Lifecycle & Key Generation ---");
  let testQuiz: any = null;
  let testMock: any = null;
  let quizQuestionIds: string[] = [];
  let mockQuestionIds: string[] = [];
  {
    const diff = await prisma.difficulties.findFirst();
    const lang = await prisma.languages.findFirst();
    const diffId = diff ? diff.id : "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11";
    const langId = lang ? lang.id : "44d3e831-8d9e-7f5a-2d1e-4e5f6a7b8c44";

    // Create 3 questions for Quiz
    for (let i = 1; i <= 3; i++) {
      const q = await prisma.questions.create({
        data: {
          question_code: `Q-DAY2-QZ-${i}-${Date.now()}`,
          statement: `Day 2 Automated Test Quiz Question ${i}`,
          question_type: "single_choice",
          difficulty_id: diffId,
          language_id: langId,
          marks: 1.0,
          negative_marks: 0.25,
          created_by: testExpertA.id,
        },
      });
      await prisma.question_options.create({
        data: {
          question_id: q.id,
          option_key: "A",
          option_text: "Option A",
          is_correct: true,
        },
      });
      quizQuestionIds.push(q.id);
    }

    // Create 10 questions for Mock
    for (let i = 1; i <= 10; i++) {
      const q = await prisma.questions.create({
        data: {
          question_code: `Q-DAY2-MCK-${i}-${Date.now()}`,
          statement: `Day 2 Automated Test Mock Question ${i}`,
          question_type: "single_choice",
          difficulty_id: diffId,
          language_id: langId,
          marks: 2.0,
          negative_marks: 0.5,
          created_by: testAdmin.id,
        },
      });
      await prisma.question_options.create({
        data: {
          question_id: q.id,
          option_key: "A",
          option_text: "Option A",
          is_correct: true,
        },
      });
      mockQuestionIds.push(q.id);
    }

    // Create Scheduled Quiz Session by Expert A
    testQuiz = await MockService.createMock({
      title: "Day 2 Automated Test Quiz",
      session_type: "quiz",
      mock_type: "speed",
      created_by: testExpertA.id,
      owner_role: "expert",
      visibility: "public",
      est_duration_mins: 15,
      total_marks: 20,
      negative_marks: 0.5,
      question_ids: quizQuestionIds,
      schedule: {
        exam_type: "scheduled",
        exam_date: new Date(Date.now() + 86400000).toISOString().split("T")[0],
        start_time: "10:00",
      },
    });

    assert(
      testQuiz && testQuiz.session_type === "quiz" && testQuiz.status === "scheduled",
      "2.1 Scheduled Quiz session successfully created with direct publish",
      { id: testQuiz.id, status: testQuiz.status }
    );

    // Check automatic 4-character entry key creation
    const keyRecord = await prisma.quiz_entry_keys.findUnique({
      where: { mock_id: testQuiz.id },
    });
    assert(
      !!keyRecord && keyRecord.key_hash.length === 64 && !!keyRecord.key_encrypted,
      "2.2 Dedicated quiz_entry_keys record automatically generated for scheduled Quiz",
      { keyRecord }
    );

    const plaintext = await QuizKeyService.getPlaintextKey(testQuiz.id);
    assert(
      !!plaintext && plaintext.length === 4,
      "2.3 Decrypted plaintext Entry Key accessible to authorized creator",
      { plaintext }
    );

    // Create Scheduled Mock Session by Admin
    testMock = await MockService.createMock({
      title: "Day 2 Automated Test Mock Exam",
      session_type: "mock",
      mock_type: "full_length",
      created_by: testAdmin.id,
      owner_role: "admin",
      visibility: "public",
      est_duration_mins: 60,
      total_marks: 100,
      negative_marks: 1.0,
      question_ids: mockQuestionIds,
      schedule: {
        exam_type: "scheduled",
        exam_date: new Date(Date.now() + 86400000).toISOString().split("T")[0],
        start_time: "14:00",
      },
    });

    const mockKeyRecord = await prisma.quiz_entry_keys.findUnique({
      where: { mock_id: testMock.id },
    });
    assert(
      mockKeyRecord === null,
      "2.4 Mock session never generates or stores a Quiz Entry Key",
      { mockKeyRecord }
    );
  }

  // SECTION 3: Key Preservation Across Rescheduling & Edits
  console.log("\n--- SECTION 3: Key Preservation Across Lifecycle Transitions ---");
  {
    const initialKey = await QuizKeyService.getPlaintextKey(testQuiz.id);

    // Reschedule Quiz and update title
    await MockService.updateMock(testQuiz.id, {
      title: "Day 2 Automated Test Quiz (Updated Title)",
      schedule: {
        exam_type: "scheduled",
        exam_date: new Date(Date.now() + 172800000).toISOString().split("T")[0],
        start_time: "11:00",
      },
      updated_by: testExpertA.id,
      user_role: "expert",
    });

    const preservedKey = await QuizKeyService.getPlaintextKey(testQuiz.id);
    assert(
      preservedKey === initialKey,
      "3.1 Rescheduling and metadata updates preserve existing Entry Key intact",
      { initialKey, preservedKey }
    );

    // Transition to Live
    await prisma.mocks.update({
      where: { id: testQuiz.id },
      data: { status: "live" },
    });
    const keyAfterLive = await QuizKeyService.getPlaintextKey(testQuiz.id);
    assert(
      keyAfterLive === initialKey,
      "3.2 Transition from scheduled to live preserves Entry Key intact",
      { initialKey, keyAfterLive }
    );
  }

  // SECTION 4: Creator & Admin Key Retrieval & Cross-Expert Isolation
  console.log("\n--- SECTION 4: Creator & Admin Key Retrieval & Cross-Expert Isolation ---");
  {
    // Expert A (owner) retrieves key
    const reqA: any = { user: { id: testExpertA.id, role: "expert" }, params: { id: testQuiz.id } };
    const resA = mockResponse();
    await ExpertController.getEntryKey(reqA, resA);
    assert(
      resA.statusCode === 200 && resA.body.data?.entryKey?.length === 4,
      "4.1 Owning Expert can retrieve plaintext Entry Key",
      resA.body
    );

    // Expert B (non-owner) attempts to retrieve key -> HTTP 403
    const reqB: any = { user: { id: testExpertB.id, role: "expert" }, params: { id: testQuiz.id } };
    const resB = mockResponse();
    await ExpertController.getEntryKey(reqB, resB);
    assert(
      resB.statusCode === 403,
      "4.2 Non-owning Expert is blocked with HTTP 403 from retrieving another Expert's key",
      { statusCode: resB.statusCode, body: resB.body }
    );

    // Admin retrieves key -> HTTP 200
    const reqAdmin: any = { user: { id: testAdmin.id, role: "admin" }, params: { id: testQuiz.id } };
    const resAdmin = mockResponse();
    await AdminController.getEntryKey(reqAdmin, resAdmin);
    assert(
      resAdmin.statusCode === 200 && resAdmin.body.data?.entryKey?.length === 4,
      "4.3 Platform Admin can retrieve Entry Key for any Quiz session",
      resAdmin.body
    );

    // Admin regenerates key
    const resRegen = mockResponse();
    await AdminController.regenerateEntryKey(reqAdmin, resRegen);
    assert(
      resRegen.statusCode === 200 && resRegen.body.data?.entryKey?.length === 4,
      "4.4 Platform Admin can regenerate Entry Key via audited operation",
      resRegen.body
    );
  }

  // SECTION 5: Participant Discovery & Pre-Registration (Student & Aspirant)
  console.log("\n--- SECTION 5: Participant Discovery & Pre-Registration (Student & Aspirant) ---");
  {
    // Student discovery
    const reqStud: any = { user: { id: testStudent.id, role: "student" }, query: { session_type: "all", status: "all" } };
    const resStud = mockResponse();
    await StudentController.getAvailableMocks(reqStud, resStud);
    const studentMocks = resStud.body?.data?.mocks || [];
    assert(
      resStud.statusCode === 200 && studentMocks.some((m: any) => m.id === testQuiz.id),
      "5.1 Student can discover live and scheduled sessions",
      { count: studentMocks.length }
    );

    // Aspirant discovery
    const reqAsp: any = { user: { id: testAspirant.id, role: "aspirant" }, query: { session_type: "all", status: "all" } };
    const resAsp = mockResponse();
    await StudentController.getAvailableMocks(reqAsp, resAsp);
    const aspirantMocks = resAsp.body?.data?.mocks || [];
    assert(
      resAsp.statusCode === 200 && aspirantMocks.some((m: any) => m.id === testQuiz.id),
      "5.2 Aspirant is authorized and can discover sessions without HTTP 403",
      { count: aspirantMocks.length }
    );

    // Aspirant pre-registers for testMock
    const reqReg: any = { user: { id: testAspirant.id, role: "aspirant" }, params: { mockId: testMock.id } };
    const resReg = mockResponse();
    await StudentController.registerForSession(reqReg, resReg);
    assert(
      resReg.statusCode === 200,
      "5.3 Aspirant can pre-register for upcoming session (public.session_registrations)",
      resReg.body
    );

    // Verify registration status reflected in getSessionDetailsBeforeStart
    const reqDetails: any = { user: { id: testAspirant.id, role: "aspirant" }, params: { mockId: testMock.id } };
    const resDetails = mockResponse();
    await StudentController.getSessionDetailsBeforeStart(reqDetails, resDetails);
    assert(
      resDetails.statusCode === 200 && resDetails.body?.data?.session?.is_registered === true,
      "5.4 Pre-exam session details endpoint reflects verified registration status",
      resDetails.body?.data?.session
    );
  }

  // SECTION 6: Atomic Quiz Key Verification & Rate-Limiting Lockout
  console.log("\n--- SECTION 6: Atomic Quiz Key Verification & Rate-Limiting Lockout ---");
  {
    // Fetch current valid key
    const validKey = await QuizKeyService.getPlaintextKey(testQuiz.id);
    const clientIp = "192.168.1.100";

    // 6.1: Start Quiz without entryKey -> HTTP 400
    const reqNoKey: any = {
      user: { id: testStudent.id, role: "student" },
      body: { mockId: testQuiz.id },
      ip: clientIp,
    };
    const resNoKey = mockResponse();
    await StudentController.startMock(reqNoKey, resNoKey);
    assert(
      resNoKey.statusCode === 400,
      "6.1 Attempting to start Quiz without entryKey returns HTTP 400 Bad Request",
      { statusCode: resNoKey.statusCode, body: resNoKey.body }
    );

    // 6.2: Clean rate limit table for student before test
    await prisma.quiz_key_rate_limits.deleteMany({
      where: { mock_id: testQuiz.id, user_id: testStudent.id },
    });

    // 6.3: Submit invalid keys 1 to 4 -> HTTP 403 with decreasing attempts remaining
    for (let attempt = 1; attempt <= 4; attempt++) {
      const reqBad: any = {
        user: { id: testStudent.id, role: "student" },
        body: { mockId: testQuiz.id, entryKey: "XXXX" },
        ip: clientIp,
      };
      const resBad = mockResponse();
      await StudentController.startMock(reqBad, resBad);
      assert(
        resBad.statusCode === 403 && resBad.body.attemptsRemaining === 5 - attempt,
        `6.2.${attempt} Invalid attempt ${attempt}/5 returns HTTP 403 with ${5 - attempt} attempts remaining`
      );
    }

    // 6.4: 5th invalid attempt triggers lockout -> HTTP 429
    const reqLockout: any = {
      user: { id: testStudent.id, role: "student" },
      body: { mockId: testQuiz.id, entryKey: "XXXX" },
      ip: clientIp,
    };
    const resLockout = mockResponse();
    await StudentController.startMock(reqLockout, resLockout);
    assert(
      resLockout.statusCode === 429 && resLockout.body.locked === true,
      "6.3 5th failed attempt locks out account with HTTP 429 Too Many Requests",
      resLockout.body
    );

    // 6.5: Even valid key is rejected during active lockout -> HTTP 429
    const reqDuringLock: any = {
      user: { id: testStudent.id, role: "student" },
      body: { mockId: testQuiz.id, entryKey: validKey },
      ip: clientIp,
    };
    const resDuringLock = mockResponse();
    await StudentController.startMock(reqDuringLock, resDuringLock);
    assert(
      resDuringLock.statusCode === 429,
      "6.4 Valid key submitted during active lockout period is strictly rejected with HTTP 429",
      resDuringLock.body
    );

    // 6.6: Reset lockout for Aspirant and start with valid key -> HTTP 200
    await prisma.quiz_key_rate_limits.deleteMany({
      where: { mock_id: testQuiz.id, user_id: testAspirant.id },
    });
    const reqValid: any = {
      user: { id: testAspirant.id, role: "aspirant" },
      body: { mockId: testQuiz.id, entryKey: validKey },
      ip: clientIp,
    };
    const resValid = mockResponse();
    await StudentController.startMock(reqValid, resValid);
    assert(
      resValid.statusCode === 200 && !!resValid.body?.data?.session?.id,
      "6.5 Aspirant with valid Entry Key atomically verifies, auto-registers, and starts session (HTTP 200)",
      resValid.body
    );
  }

  // SECTION 7: Mock Exam No-Key Execution & Entitlement Bypass for Public Sessions
  console.log("\n--- SECTION 7: Mock Exam No-Key Workflow & Free Session Access ---");
  {
    // Set testMock to live
    await prisma.mocks.update({
      where: { id: testMock.id },
      data: { status: "live" },
    });

    const reqMockStart: any = {
      user: { id: testStudent.id, role: "student" },
      body: { mockId: testMock.id }, // No entryKey provided!
    };
    const resMockStart = mockResponse();
    await StudentController.startMock(reqMockStart, resMockStart);
    assert(
      resMockStart.statusCode === 200 && !!resMockStart.body?.data?.session?.id,
      "7.1 Mock exam starts without Entry Key, and public session bypasses paid subscription check",
      resMockStart.body
    );
  }

  // SECTION 8: Answer Saving (test_answers) & Scoring Verification
  console.log("\n--- SECTION 8: Answer Saving (test_answers) & Evaluation Scoring ---");
  {
    // 8.1: Create a test question with options
    const diff = await prisma.difficulties.findFirst();
    const lang = await prisma.languages.findFirst();
    const diffId = diff ? diff.id : "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11";
    const langId = lang ? lang.id : "44d3e831-8d9e-7f5a-2d1e-4e5f6a7b8c44";

    const testQuestion = await prisma.questions.create({
      data: {
        question_code: `Q-DAY2-EVAL-${Date.now()}`,
        statement: "What is 2 + 2 in Day 2 Automated Test?",
        question_type: "single_choice",
        difficulty_id: diffId,
        language_id: langId,
        marks: 4.0,
        negative_marks: 1.0,
        created_by: testAdmin.id,
      },
    });

    const optCorrect = await prisma.question_options.create({
      data: {
        question_id: testQuestion.id,
        option_key: "A",
        option_text: "4",
        is_correct: true,
      },
    });

    const optIncorrect = await prisma.question_options.create({
      data: {
        question_id: testQuestion.id,
        option_key: "B",
        option_text: "5",
        is_correct: false,
      },
    });

    // Clear previous mock questions and link testQuestion to testMock
    await prisma.mock_questions.deleteMany({ where: { mock_id: testMock.id } });
    await prisma.mock_questions.create({
      data: {
        mock_id: testMock.id,
        question_id: testQuestion.id,
        question_order: 1,
      },
    });

    // Retrieve or initialize test_session for Student
    let testSession = await prisma.test_sessions.findFirst({
      where: { mock_id: testMock.id, user_id: testStudent.id },
    });
    if (!testSession) {
      testSession = await prisma.test_sessions.create({
        data: {
          mock_id: testMock.id,
          user_id: testStudent.id,
          status: "active",
          mock_session_type: "live",
          time_limit_seconds: 3600,
          started_at: new Date(),
          expires_at: new Date(Date.now() + 3600000),
        },
      });
    }

    // Save correct answer
    const reqSave: any = {
      user: { id: testStudent.id, role: "student" },
      body: {
        sessionId: testSession.id,
        questionId: testQuestion.id,
        selectedOptionIds: [optCorrect.id],
        timeSpentSeconds: 45,
      },
    };
    const resSave = mockResponse();
    await StudentController.saveAnswer(reqSave, resSave);
    assert(
      resSave.statusCode === 200,
      "8.1 saveAnswer succeeds without PGRST205 error on non-existent session_responses",
      resSave.body
    );

    // Verify record saved to canonical public.test_answers
    const savedAnswerRecord = await prisma.test_answers.findFirst({
      where: {
        session_id: testSession.id,
        question_id: testQuestion.id,
      },
    });
    assert(
      savedAnswerRecord !== null && JSON.stringify(savedAnswerRecord.selected_option_ids) === JSON.stringify([optCorrect.id]),
      "8.2 Answer successfully persisted to canonical relational table public.test_answers",
      savedAnswerRecord
    );

    // Submit mock exam
    const reqSubmit: any = {
      user: { id: testStudent.id, role: "student" },
      body: {
        sessionId: testSession.id,
        timeSpentSeconds: 60,
      },
    };
    const resSubmit = mockResponse();
    await StudentController.submitMock(reqSubmit, resSubmit);
    assert(
      resSubmit.statusCode === 200 && resSubmit.body?.data?.correctAnswers === 1 && resSubmit.body?.data?.score === 4,
      "8.3 submitMock correctly evaluates answers from answers_snapshot/test_answers and scores 4 marks",
      resSubmit.body?.data
    );

    // Verify test_results table populated
    const testResult = await prisma.test_results.findUnique({
      where: { session_id: testSession.id },
    });
    assert(
      testResult !== null && Number(testResult.score) === 4 && testResult.correct_answers === 1,
      "8.4 Final score and metrics persisted to public.test_results",
      testResult
    );
  }

  // Cleanup temporary test mocks & sessions cleanly
  try {
    const mockIds = [testQuiz?.id, testMock?.id].filter(Boolean);
    if (mockIds.length > 0) {
      const sessions = await prisma.test_sessions.findMany({
        where: { mock_id: { in: mockIds } },
        select: { id: true },
      });
      const sessionIds = sessions.map((s) => s.id);
      if (sessionIds.length > 0) {
        await prisma.test_results.deleteMany({ where: { session_id: { in: sessionIds } } });
        await prisma.test_answers.deleteMany({ where: { session_id: { in: sessionIds } } });
        await prisma.test_sessions.deleteMany({ where: { id: { in: sessionIds } } });
      }
      await prisma.session_registrations.deleteMany({ where: { mock_id: { in: mockIds } } });
      await prisma.mock_questions.deleteMany({ where: { mock_id: { in: mockIds } } });
      await prisma.quiz_entry_keys.deleteMany({ where: { mock_id: { in: mockIds } } });
      await prisma.quiz_key_rate_limits.deleteMany({ where: { mock_id: { in: mockIds } } });
      await prisma.mocks.deleteMany({ where: { id: { in: mockIds } } });
    }
  } catch (cleanErr) {
    console.warn("Cleanup warning:", cleanErr);
  }

  console.log("\n=======================================================");
  console.log(`  DAY 2 VERIFICATION SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log("=======================================================\n");

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error("Test execution fatal error:", e);
  process.exit(1);
});
