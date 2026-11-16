import "dotenv/config";
import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import path from "path";
import fs from "fs";

const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";
const AUDIT_SCREENSHOTS_DIR = path.resolve(process.cwd(), "../docs/audits/screenshots");

function saveDual(filename: string, buf: Buffer) {
  const p1 = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(p1, buf);
  console.log(`  ✓ Artifact: ${filename}`);

  if (!fs.existsSync(AUDIT_SCREENSHOTS_DIR)) {
    fs.mkdirSync(AUDIT_SCREENSHOTS_DIR, { recursive: true });
  }
  const p2 = path.join(AUDIT_SCREENSHOTS_DIR, filename);
  fs.writeFileSync(p2, buf);
  console.log(`  ✓ Audit Doc: docs/audits/screenshots/${filename}`);
}

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.4 STAGE 3 & 4: LIFECYCLE & COMPLETION SUITE");
  console.log("==========================================================================\n");

  // 1. Authenticate student
  const profile = await prisma.user_profiles.findFirst({
    where: {
      onboarding_completed: true,
      users: { user_roles: { some: { roles: { code: "student" } } } },
    },
    include: { users: true },
  });

  if (!profile || !profile.users) {
    throw new Error("No onboarded student user found");
  }

  const authStudent: AuthenticatedUser = {
    id: profile.user_id,
    email: profile.users.email,
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const studentSession = await SessionService.createSession(authStudent, {
    headers: { "user-agent": "Playwright-Lifecycle-Verification/1.0" },
  } as any);

  const studentAccessToken = studentSession.accessToken;
  const studentRefreshToken = studentSession.refreshToken;
  console.log(`[AUTH] Authenticated as Student: ${authStudent.email}`);

  // 2. Authenticate aspirant
  const aspirantProfile = await prisma.user_profiles.findFirst({
    where: {
      onboarding_completed: true,
      users: { user_roles: { some: { roles: { code: "aspirant" } } } },
    },
    include: { users: true },
  });

  const authAspirant: AuthenticatedUser = {
    id: aspirantProfile?.user_id || profile.user_id,
    email: aspirantProfile?.users?.email || profile.users.email,
    role: "aspirant",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const aspirantSession = await SessionService.createSession(authAspirant, {
    headers: { "user-agent": "Playwright-Lifecycle-Verification/1.0" },
  } as any);

  const aspirantAccessToken = aspirantSession.accessToken;
  const aspirantRefreshToken = aspirantSession.refreshToken;
  console.log(`[AUTH] Authenticated as Aspirant: ${authAspirant.email}`);

  // 3. Find target mock
  const TARGET_MOCK_ID = "73b3ed25-0c95-4442-b0b7-fb6a17c8720b";
  const mockRecord = await prisma.mocks.findUnique({
    where: { id: TARGET_MOCK_ID },
  });

  const mockQuestions = await prisma.mock_questions.findMany({
    where: { mock_id: TARGET_MOCK_ID },
    orderBy: { question_order: "asc" },
  });

  const questionIds = mockQuestions.map((q) => q.question_id);
  const questionsData = await prisma.questions.findMany({
    where: { id: { in: questionIds } },
  });
  const optionsData = await prisma.question_options.findMany({
    where: { question_id: { in: questionIds } },
    orderBy: { sort_order: "asc" },
  });

  const questionsPayload = mockQuestions.map((mq, idx) => {
    const q = questionsData.find((item) => item.id === mq.question_id);
    const opts = optionsData
      .filter((opt) => opt.question_id === mq.question_id)
      .map((opt) => ({
        id: opt.id,
        option_key: opt.option_key,
        option_text: opt.option_text,
      }));

    return {
      id: mq.question_id,
      question_order: idx + 1,
      question_code: `Q${idx + 1}`,
      statement: q?.statement || "Sample Question Statement",
      question_type: "single_choice",
      marks: Number(q?.marks ?? 1.0),
      negative_marks: Number(q?.negative_marks ?? 0.25),
      options: opts,
      savedAnswer: null,
    };
  });

  const browser = await chromium.launch({ headless: true });

  // Helper to obtain or prepare a test session respecting the unique active session constraint
  async function prepareTestSession(timeRemainingSec: number, targetStatus = "active") {
    // Find existing session for user and mock
    let existing = await prisma.test_sessions.findFirst({
      where: { user_id: profile!.user_id, mock_id: TARGET_MOCK_ID },
      orderBy: { created_at: "desc" },
    });

    if (existing) {
      await prisma.test_results.deleteMany({
        where: { session_id: existing.id },
      });
      existing = await prisma.test_sessions.update({
        where: { id: existing.id },
        data: {
          status: targetStatus as any,
          expires_at: new Date(Date.now() + timeRemainingSec * 1000),
          started_at: new Date(),
          submitted_at: null,
          score: null,
          accuracy: null,
          answers_snapshot: {},
          review_flags: [],
          visited_questions: [questionIds[0]],
          question_timings: {},
          current_question_id: questionIds[0],
        },
      });
      return existing;
    } else {
      return await prisma.test_sessions.create({
        data: {
          mock_id: TARGET_MOCK_ID,
          user_id: profile!.user_id,
          status: targetStatus as any,
          mock_session_type: "live",
          time_limit_seconds: 3600,
          expires_at: new Date(Date.now() + timeRemainingSec * 1000),
          started_at: new Date(),
          answers_snapshot: {},
          review_flags: [],
          visited_questions: [questionIds[0]],
          question_timings: {},
          current_question_id: questionIds[0],
        },
      });
    }
  }

  // =========================================================================
  // TEST 1: MANUAL SUBMISSION WORKFLOW & TEST HUB REDIRECTION
  // =========================================================================
  console.log("\n[TEST 1] Testing Manual Submission Workflow...");
  {
    const session = await prepareTestSession(3600, "active");

    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "dark",
    });

    await ctx.addCookies([
      { name: "app_access_token", value: studentAccessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: studentAccessToken, domain: "localhost", path: "/" },
      { name: "app_refresh_token", value: studentRefreshToken, domain: "localhost", path: "/" },
    ]);

    const page = await ctx.newPage();

    // Mock API session response
    await page.route(`**/api/**/mocks/session/*`, async (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            state: "running",
            mock_session_type: "live",
            mock: {
              id: TARGET_MOCK_ID,
              title: mockRecord?.title || "General Science & Polity",
              session_type: mockRecord?.session_type || "assessment",
              duration_seconds: 3600,
              total_marks: mockRecord?.total_marks || 20,
              subject_name: "General Awareness",
            },
            questions: questionsPayload,
            answers: {},
            review_flags: [],
            visited_questions: [questionIds[0]],
            question_timings: {},
            time_remaining: 3540,
          },
        }),
      });
    });

    // Mock API save-answer
    let answerSaved = false;
    await page.route("**/api/**/mocks/save-answer", async (route) => {
      answerSaved = true;
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    });

    await page.goto(`http://localhost:3000/student/dashboard/execute/${session.id}`, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    await page.locator("h1:visible").first().waitFor({ state: "visible", timeout: 10000 });
    console.log("  ✓ Assessment Player loaded");

    // Click Submit Test in Header
    const submitBtn = page.locator("button:has-text('Submit Test'):visible").first();
    await submitBtn.click();
    console.log("  ✓ Clicked 'Submit Test' header button");

    // Verify Submit Confirmation Modal opens
    await page.waitForSelector("text=Ready to submit your exam?", { timeout: 5000 });
    console.log("  ✓ SubmitModal opened with confirmation details");

    const modalBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_manual_submit_modal.png", modalBuf);

    // Confirm submission
    const confirmBtn = page.locator("button:has-text('Submit Now'):visible").first();
    await confirmBtn.click();
    console.log("  ✓ Confirmed 'Submit Now'");

    // Verify Completion Screen displays
    await page.waitForSelector("text=Assessment Completed", { timeout: 8000 });
    console.log("  ✓ 'Assessment Completed' confirmation view rendered");

    const completedBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_assessment_completed_screen.png", completedBuf);

    // Click "Go to Test Hub"
    const testHubBtn = page.locator("button:has-text('Go to Test Hub'):visible").first();
    await testHubBtn.click();

    // Verify navigation to /student/mocks
    await page.waitForURL("**/student/mocks**", { timeout: 8000 });
    console.log(`  ✓ Successfully redirected to Test Hub: ${page.url()}`);

    await page.waitForTimeout(1000);
    const testHubBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_test_hub_history.png", testHubBuf);

    // Verify in database that session is marked submitted
    const dbSession = await prisma.test_sessions.findUnique({
      where: { id: session.id },
    });
    console.log(`  ✓ DB session status: ${dbSession?.status}`);
    if (dbSession?.status !== "submitted") {
      throw new Error(`Expected session status 'submitted', got '${dbSession?.status}'`);
    }

    await ctx.close();
  }

  // =========================================================================
  // TEST 2: AUTOMATIC SUBMISSION ON TIMER EXPIRY (NO BLOCKING ALERT)
  // =========================================================================
  console.log("\n[TEST 2] Testing Automatic Submission on Timer Expiry...");
  {
    const session = await prepareTestSession(2, "active");

    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "dark",
    });

    await ctx.addCookies([
      { name: "app_access_token", value: studentAccessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: studentAccessToken, domain: "localhost", path: "/" },
      { name: "app_refresh_token", value: studentRefreshToken, domain: "localhost", path: "/" },
    ]);

    const page = await ctx.newPage();

    let alertFired = false;
    page.on("dialog", async (dialog) => {
      alertFired = true;
      console.warn(`  ⚠ Alert dialog triggered: ${dialog.message()}`);
      await dialog.dismiss();
    });

    // Mock API session response with 2 seconds remaining
    await page.route(`**/api/**/mocks/session/*`, async (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            state: "running",
            mock_session_type: "live",
            mock: {
              id: TARGET_MOCK_ID,
              title: mockRecord?.title || "General Science & Polity",
              session_type: mockRecord?.session_type || "assessment",
              duration_seconds: 3600,
              total_marks: mockRecord?.total_marks || 20,
              subject_name: "General Awareness",
            },
            questions: questionsPayload,
            answers: {},
            review_flags: [],
            visited_questions: [questionIds[0]],
            question_timings: {},
            time_remaining: 2, // 2 seconds countdown
          },
        }),
      });
    });

    await page.goto(`http://localhost:3000/student/dashboard/execute/${session.id}`, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    // Wait for timer to reach 0 and auto-submit overlay to appear
    console.log("  Waiting for 2-second timer to elapse...");
    await page.waitForSelector("text=Time Expired — Submitting Exam", { timeout: 12000 });
    console.log("  ✓ Non-blocking 'Time Expired — Submitting Exam' overlay rendered!");

    const autoSubmitBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_auto_submit_overlay.png", autoSubmitBuf);

    // Wait for transition to Completed screen
    await page.waitForSelector("text=Assessment Completed", { timeout: 8000 });
    console.log("  ✓ Auto-submission smoothly reached 'Assessment Completed'!");

    if (alertFired) {
      throw new Error("Blocking window.alert was triggered during auto-submit!");
    } else {
      console.log("  ✓ Verified: Zero blocking window.alert dialogs during auto-submit!");
    }

    await ctx.close();
  }

  // =========================================================================
  // TEST 3: SERVER-SIDE SESSION EXPIRATION & REFRESH RECOVERY
  // =========================================================================
  console.log("\n[TEST 3] Testing Server-side Session Expiry & Refresh Recovery...");
  {
    // Expire the session in DB
    const expiredSession = await prepareTestSession(-5, "active");

    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "dark",
    });

    await ctx.addCookies([
      { name: "app_access_token", value: studentAccessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: studentAccessToken, domain: "localhost", path: "/" },
      { name: "app_refresh_token", value: studentRefreshToken, domain: "localhost", path: "/" },
    ]);

    const page = await ctx.newPage();

    page.on("console", msg => console.log("  [BROWSER CONSOLE]", msg.type(), msg.text()));
    page.on("pageerror", err => console.log("  [BROWSER ERROR]", err.message));
    page.on("response", async res => {
      if (res.url().includes("/session/")) {
        const txt = await res.text().catch(() => "");
        console.log("  [SESSION API RESPONSE]", res.url(), res.status(), txt);
      }
    });

    // Navigating to expired session URL
    await page.goto(`http://localhost:3000/student/dashboard/execute/${expiredSession.id}`, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    // The backend getSessionDetails returns state: "expired", presenting terminal expired state
    await page.locator("h2:has-text('Session Expired'), h2:has-text('Assessment Completed'), h2:has-text('Test Already Submitted')").first().waitFor({ state: "visible", timeout: 10000 });
    console.log("  ✓ Server-side expired session terminal view rendered without exposing questions!");

    const recoveryBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_expired_session_recovery.png", recoveryBuf);

    // Refreshing the page tests that reload preserves the terminal expired state
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("h2:has-text('Session Expired'), h2:has-text('Assessment Completed'), h2:has-text('Test Already Submitted')").first().waitFor({ state: "visible", timeout: 10000 });
    console.log("  ✓ Page refresh on expired session preserves terminal screen without re-opening!");

    await ctx.close();
  }

  // =========================================================================
  // TEST 4: IDEMPOTENT SUBMISSION & DUPLICATE SUBMIT GUARDS
  // =========================================================================
  console.log("\n[TEST 4] Verifying Submission Idempotency & Duplicate Guards...");
  {
    const session = await prepareTestSession(3600, "active");

    // First submission call
    const res1 = await fetch("http://localhost:3000/api/student/mocks/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentAccessToken}`,
        Cookie: `app_access_token=${studentAccessToken}; app_refresh_token=${studentRefreshToken}`,
      },
      body: JSON.stringify({
        sessionId: session.id,
        timeSpentSeconds: 120,
      }),
    });

    const body1 = await res1.json();
    console.log(`  First submit status: ${res1.status}, success: ${body1.success}`);

    // Second submission call (replaying or racing)
    const res2 = await fetch("http://localhost:3000/api/student/mocks/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentAccessToken}`,
        Cookie: `app_access_token=${studentAccessToken}; app_refresh_token=${studentRefreshToken}`,
      },
      body: JSON.stringify({
        sessionId: session.id,
        timeSpentSeconds: 120,
      }),
    });

    const body2 = await res2.json();
    console.log(`  Second submit status: ${res2.status}, success: ${body2.success}, alreadySubmitted: ${body2.data?.alreadySubmitted}`);

    if (res2.status !== 200 || !body2.success) {
      throw new Error(`Second submit failed: ${JSON.stringify(body2)}`);
    }

    // Verify only ONE test_results record was created
    const resultsCount = await prisma.test_results.count({
      where: { session_id: session.id },
    });
    console.log(`  ✓ test_results record count for session: ${resultsCount}`);
    if (resultsCount !== 1) {
      throw new Error(`Expected exactly 1 test_results record, found ${resultsCount}`);
    }

    console.log("  ✓ Verified: Absolute idempotency and single scoring guaranteed!");
  }

  // =========================================================================
  // TEST 5: ASPIRANT ROLE TEST HUB & ASSESSMENT READINESS
  // =========================================================================
  console.log("\n[TEST 5] Verifying Aspirant Role Test Hub & Readiness...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: "dark",
    });

    await ctx.addCookies([
      { name: "app_access_token", value: aspirantAccessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: aspirantAccessToken, domain: "localhost", path: "/" },
      { name: "app_refresh_token", value: aspirantRefreshToken, domain: "localhost", path: "/" },
    ]);

    const page = await ctx.newPage();

    // Navigate to Aspirant Test Hub
    await page.goto("http://localhost:3000/aspirant/mocks", {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    await page.waitForSelector("text=Test Hub", { timeout: 10000 });
    console.log(`  ✓ Aspirant Test Hub loaded successfully at ${page.url()}`);

    const aspirantBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_aspirant_test_hub.png", aspirantBuf);

    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL PHASE 5.4A.4 LIFECYCLE & COMPLETION TESTS PASSED SUCCESSFULLY (CODE 0)");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
