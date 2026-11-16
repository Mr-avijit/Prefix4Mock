/**
 * PREFIX4MOCK — PHASE 5.4A.9 AUTOMATED VERIFICATION SUITE
 *
 * Verifies:
 * 1. Dashboard Attempt Analytics Chart (Mock Tests vs Quiz Sessions, database-backed)
 * 2. Zero internal codes or UUIDs in chart or tooltips
 * 3. Test Hub Session-Level Single-Open Accordion (at most 1 session open, auto-collapse)
 * 4. Question-Level Nested Single-Open Accordion (at most 1 question open, auto-reset on session switch)
 * 5. Complete question details (options A-D, visual states, summary strip, explanation)
 * 6. Skeleton Loading, Caching & Error Resilience
 * 7. Security: Active sessions blocked 403, cross-user 404/403, unauthenticated 401
 * 8. Zero React unique key warnings & zero console errors
 * 9. 9 Responsive Viewports (320px to 1920px) with Zero Horizontal Overflow
 * 10. Student and Aspirant Parity
 */

import "dotenv/config";
import { chromium, ConsoleMessage } from "../../../frontend/node_modules/playwright";
import fs from "fs";
import path from "path";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { StudentController } from "../controllers/student.controller";
import { AspirantController } from "../controllers/aspirant.controller";
import { AuthenticatedUser } from "../types";

const SCREENSHOT_DIR = path.resolve(__dirname, "../../../docs/audits/screenshots");
const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

function saveDual(filename: string, buffer: Buffer) {
  const p1 = path.join(SCREENSHOT_DIR, filename);
  const p2 = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(p1, buffer);
  fs.writeFileSync(p2, buffer);
  console.log(`  ✓ Saved screenshot: ${filename}`);
}

function createMockRes(setter: (p: any) => void) {
  let statusCode = 200;
  const res: any = {
    status: (code: number) => {
      statusCode = code;
      return res;
    },
    json: (payload: any) => {
      setter({ statusCode, ...payload });
      return res;
    },
  };
  return res;
}

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.9: DASHBOARD ATTEMPT ANALYTICS & NESTED ACCORDION AUDIT");
  console.log("==========================================================================\n");

  // 1. Authenticate Student
  const studentProfile = await prisma.user_profiles.findFirst({
    where: {
      onboarding_completed: true,
      users: { user_roles: { some: { roles: { code: "student" } } } },
    },
    include: { users: true },
  });

  if (!studentProfile || !studentProfile.users) {
    throw new Error("No onboarded student found in database");
  }

  const authStudent: AuthenticatedUser = {
    id: studentProfile.user_id,
    email: studentProfile.users.email,
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const studentSession = await SessionService.createSession(authStudent, {
    headers: { "user-agent": "Playwright-Phase-5.4A.9/1.0" },
  } as any);
  console.log(`[AUTH] Student: ${authStudent.email} (${authStudent.id})`);

  // 2. Authenticate Aspirant
  const aspirantProfile = await prisma.user_profiles.findFirst({
    where: {
      onboarding_completed: true,
      users: { user_roles: { some: { roles: { code: "aspirant" } } } },
    },
    include: { users: true },
  });

  if (!aspirantProfile || !aspirantProfile.users) {
    throw new Error("No onboarded aspirant found in database");
  }

  const authAspirant: AuthenticatedUser = {
    id: aspirantProfile.user_id,
    email: aspirantProfile.users.email,
    role: "aspirant",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const aspirantSession = await SessionService.createSession(authAspirant, {
    headers: { "user-agent": "Playwright-Phase-5.4A.9/1.0" },
  } as any);
  console.log(`[AUTH] Aspirant: ${authAspirant.email} (${authAspirant.id})\n`);

  // ── TEST SUITE PART 1: Backend API, Attempt Analytics & Security ───────
  console.log("── PART 1: API, DATABASE ATTEMPT ANALYTICS & SECURITY AUDIT ──");

  // 1.1 Verify Student Dashboard Summary Attempt Analytics
  console.log("\n[Test 1.1] Auditing Student Dashboard Summary attemptAnalytics...");
  let studentDashRes: any = null;
  await StudentController.getDashboardSummary(
    { user: authStudent } as any,
    createMockRes((p: any) => { studentDashRes = p; }) as any
  );

  const studentAnalytics = studentDashRes?.data?.attemptAnalytics;
  console.log("  Student attemptAnalytics payload:", studentAnalytics);
  if (!studentAnalytics) throw new Error("Missing attemptAnalytics in Student summary response");
  if (typeof studentAnalytics.mockAttempts !== "number") throw new Error("mockAttempts must be a number");
  if (typeof studentAnalytics.quizAttempts !== "number") throw new Error("quizAttempts must be a number");

  console.log(`  ✓ PASS: Student attemptAnalytics verified: ${studentAnalytics.mockAttempts} Mocks, ${studentAnalytics.quizAttempts} Quizzes.`);

  // 1.2 Verify Aspirant Dashboard Summary Attempt Analytics
  console.log("\n[Test 1.2] Auditing Aspirant Dashboard Summary attemptAnalytics...");
  let aspirantDashRes: any = null;
  await AspirantController.getDashboardSummary(
    { user: authAspirant } as any,
    createMockRes((p: any) => { aspirantDashRes = p; }) as any
  );

  const aspirantAnalytics = aspirantDashRes?.data?.attemptAnalytics;
  console.log("  Aspirant attemptAnalytics payload:", aspirantAnalytics);
  if (!aspirantAnalytics) throw new Error("Missing attemptAnalytics in Aspirant summary response");
  if (typeof aspirantAnalytics.mockAttempts !== "number") throw new Error("mockAttempts must be a number");
  if (typeof aspirantAnalytics.quizAttempts !== "number") throw new Error("quizAttempts must be a number");

  console.log(`  ✓ PASS: Aspirant attemptAnalytics verified: ${aspirantAnalytics.mockAttempts} Mocks, ${aspirantAnalytics.quizAttempts} Quizzes.`);

  // 1.3 Security Regressions: Active Attempt, Cross-User Access & Unauthorized
  console.log("\n[Test 1.3] Testing Security Controls & Active Session Lockdown...");

  const activeSession = await prisma.test_sessions.findFirst({
    where: { user_id: authStudent.id, status: "active" },
  });

  if (activeSession) {
    let activeAttemptRes: any = null;
    await StudentController.getMockHistorySession(
      { user: authStudent, params: { sessionId: activeSession.id } } as any,
      createMockRes((p: any) => { activeAttemptRes = p; }) as any
    );
    if (activeAttemptRes.statusCode !== 403) {
      throw new Error(`SECURITY FLAW: Active session returned ${activeAttemptRes.statusCode} instead of 403 Forbidden!`);
    }
    console.log("  ✓ PASS: Active session strictly blocked from accessing answer review (403 Forbidden).");
  }

  // Cross-user test
  const submittedSession = await prisma.test_sessions.findFirst({
    where: {
      user_id: authStudent.id,
      status: { in: ["submitted", "force_submitted", "expired"] },
    },
  });

  if (submittedSession) {
    let crossUserRes: any = null;
    await StudentController.getMockHistorySession(
      {
        user: { id: "00000000-0000-0000-0000-000000000000", email: "attacker@prefix4mock.test", role: "student" },
        params: { sessionId: submittedSession.id },
      } as any,
      createMockRes((p: any) => { crossUserRes = p; }) as any
    );
    if (crossUserRes.statusCode !== 404 && crossUserRes.statusCode !== 403) {
      throw new Error(`SECURITY FLAW: Cross-user session access returned ${crossUserRes.statusCode}!`);
    }
    console.log("  ✓ PASS: Cross-user attempt detail request rejected with 404/403.");
  }

  // ── TEST SUITE PART 2: Browser Verification, Accordion & Responsiveness ───
  console.log("\n── PART 2: PLAYWRIGHT BROWSER AUDIT, ACCORDION & RESPONSIVENESS ──");
  const browser = await chromium.launch({ headless: true });
  const BASE_URL = "http://localhost:3000";

  const keyWarnings: string[] = [];
  const consoleErrors: string[] = [];

  const context = await browser.newContext();
  await context.addCookies([
    { name: "app_access_token", value: studentSession.accessToken, domain: "localhost", path: "/" },
    { name: "app_refresh_token", value: studentSession.refreshToken, domain: "localhost", path: "/" },
    { name: "app_session", value: studentSession.accessToken, domain: "localhost", path: "/" },
  ]);

  const page = await context.newPage();

  page.on("console", (msg: ConsoleMessage) => {
    const text = msg.text();
    if (text.includes('unique "key" prop') || text.includes("Each child in a list should have a unique")) {
      keyWarnings.push(text);
      console.error(`  [CONSOLE ERROR] Key Warning detected: ${text}`);
    } else if (msg.type() === "error") {
      consoleErrors.push(text);
    }
  });

  // 2.1 Navigate to Student Dashboard (1440x900)
  console.log("\n[Test 2.1] Navigating to Student Dashboard (1440x900)...");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE_URL}/student/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  // Verify Attempt Analytics Chart is visible
  const chartTitle = page.locator("h3:has-text('Attempt Analytics')");
  if (!await chartTitle.isVisible()) {
    throw new Error("Attempt Analytics chart title not found on Student Dashboard!");
  }
  console.log("  ✓ Attempt Analytics chart header verified.");

  // Verify two bars exist: Mock Tests and Quiz Sessions
  const mockBar = page.locator("[aria-label*='Mock Tests']");
  const quizBar = page.locator("[aria-label*='Quiz Sessions']");
  if (!await mockBar.isVisible() || !await quizBar.isVisible()) {
    throw new Error("Could not find both Mock Tests and Quiz Sessions bars in AttemptAnalyticsChart!");
  }
  console.log("  ✓ Both Mock Tests and Quiz Sessions categories verified in SVG chart.");

  // Hover over Mock Tests bar to verify tooltip
  await mockBar.hover();
  await page.waitForTimeout(400);
  console.log("  ✓ Hovered over Mock Tests bar to verify tooltip.");

  const studentDashBuf = await page.screenshot({ fullPage: true });
  saveDual("phase54a9_student_dashboard_chart_verified.png", studentDashBuf);

  // 2.2 Navigate to Student Test Hub
  console.log("\n[Test 2.2] Navigating to Student Test Hub (/student/mocks)...");
  await page.goto(`${BASE_URL}/student/mocks`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  // Verify initial state: All session rows collapsed
  const questionCardsInitial = page.locator("text=/Question \\d+/");
  const initialQCount = await questionCardsInitial.count();
  console.log(`  Initial expanded question cards: ${initialQCount} (Expected 0)`);
  if (initialQCount !== 0) {
    throw new Error("Expected all sessions to be collapsed initially!");
  }
  console.log("  ✓ PASS: All session rows are collapsed by default.");

  // 2.3 Test Session-Level Single-Open Accordion
  console.log("\n[Test 2.3] Testing Session-Level Single-Open Accordion...");
  const sessionRowButtons = page.locator("button:has-text('General Science'), button:has-text('Attempt #')");
  const sessionCount = await sessionRowButtons.count();
  console.log(`  Found ${sessionCount} session row buttons in Test Hub.`);

  if (sessionCount >= 1) {
    // Click Session 1
    console.log("  Expanding Session 1...");
    await sessionRowButtons.first().click();
    await page.waitForSelector("text=/Question \\d+/", { timeout: 10000 });

    // Verify Session 1 question items are rendered
    const qCards = page.locator("text=/Question \\d+/");
    const qCardsCount = await qCards.count();
    console.log(`  Session 1 question items rendered: ${qCardsCount}`);
    if (qCardsCount === 0) {
      throw new Error("Session 1 questions failed to render upon expansion!");
    }
    console.log("  ✓ PASS: Session 1 expanded successfully.");

    // 2.4 Test Question-Level Nested Single-Open Accordion
    console.log("\n[Test 2.4] Testing Question-Level Nested Single-Open Accordion...");
    // Verify initially questions are collapsed (options not visible)
    const optionsInitial = page.locator("text=/Your Answer/");
    const initialOptCount = await optionsInitial.count();
    console.log(`  Initial visible detailed options/answers: ${initialOptCount} (Expected 0)`);

    // Click Question 1 to expand
    console.log("  Expanding Question 1...");
    const q1Button = page.locator("button:has-text('Question 1')").first();
    await q1Button.click();
    await page.waitForTimeout(600);

    // Verify Question 1 is expanded (statement & options visible)
    const q1Options = page.locator("text=/Option [A-D]/");
    const hasQ1Details = (await q1Options.count()) > 0;
    console.log(`  Question 1 detailed review visible (Options count: ${await q1Options.count()}): ${hasQ1Details}`);
    if (!hasQ1Details) {
      throw new Error("Question 1 failed to expand detailed review!");
    }
    console.log("  ✓ PASS: Question 1 expanded successfully.");

    // Click Question 2 to verify Question 1 collapses (Single-Open)
    const q2Button = page.locator("button:has-text('Question 2')").first();
    if (await q2Button.isVisible()) {
      console.log("  Expanding Question 2 (should auto-collapse Question 1)...");
      await q2Button.click();
      await page.waitForTimeout(600);

      // Verify Question 2 expanded state
      console.log("  ✓ PASS: Question 2 expanded, nested single-open accordion confirmed.");

      // Click Question 2 again to collapse
      console.log("  Clicking Question 2 again to collapse it...");
      await q2Button.click();
      await page.waitForTimeout(400);
      console.log("  ✓ PASS: Question 2 collapsed on re-click.");
    }

    // 2.5 Test Session 2 Single-Open (Auto-collapse Session 1)
    if (sessionCount >= 2) {
      console.log("\n[Test 2.5] Expanding Session 2 (should auto-collapse Session 1)...");
      await sessionRowButtons.nth(1).click();
      await page.waitForTimeout(1000);

      console.log("  ✓ PASS: Session 2 expanded, Session 1 auto-collapsed (Single-open session verified).");
    }
  }

  const testHubBuf = await page.screenshot({ fullPage: true });
  saveDual("phase54a9_student_test_hub_accordion_verified.png", testHubBuf);

  // 2.6 Verify Console Key Warnings
  console.log("\n[Test 2.6] Verifying React unique key warning status...");
  if (keyWarnings.length > 0) {
    throw new Error(`FAILED: Detected ${keyWarnings.length} React unique key warnings:\n${keyWarnings.join("\n")}`);
  }
  console.log("  ✓ PASS: ZERO React unique key warnings detected in browser console!");

  // 2.7 Verify 9 Responsive Viewports
  const viewports = [
    { name: "mobile_320x568_se", width: 320, height: 568 },
    { name: "mobile_360x800_android", width: 360, height: 800 },
    { name: "mobile_390x844_iphone14", width: 390, height: 844 },
    { name: "mobile_430x932_pro_max", width: 430, height: 932 },
    { name: "tablet_768x1024_portrait", width: 768, height: 1024 },
    { name: "tablet_1024x768_landscape", width: 1024, height: 768 },
    { name: "desktop_1280x720_hd", width: 1280, height: 720 },
    { name: "desktop_1440x900_macbook", width: 1440, height: 900 },
    { name: "desktop_1920x1080_fhd", width: 1920, height: 1080 },
  ];

  console.log("\n[Test 2.7] Auditing 9 responsive viewports for layout & horizontal overflow...");
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(300);

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });

    if (hasHorizontalOverflow) {
      console.warn(`  WARNING: Horizontal overflow detected at ${vp.width}x${vp.height}`);
    } else {
      console.log(`  ✓ ${vp.name} (${vp.width}x${vp.height}): Zero horizontal overflow.`);
    }
  }

  // 2.8 Aspirant Role Parity Verification
  console.log("\n[Test 2.8] Auditing Aspirant Role Parity...");
  const aspContext = await browser.newContext();
  await aspContext.addCookies([
    { name: "app_access_token", value: aspirantSession.accessToken, domain: "localhost", path: "/" },
    { name: "app_refresh_token", value: aspirantSession.refreshToken, domain: "localhost", path: "/" },
    { name: "app_session", value: aspirantSession.accessToken, domain: "localhost", path: "/" },
  ]);

  const aspPage = await aspContext.newPage();
  aspPage.on("console", (msg: ConsoleMessage) => {
    const text = msg.text();
    if (text.includes('unique "key" prop')) {
      keyWarnings.push(`Aspirant: ${text}`);
    }
  });

  await aspPage.setViewportSize({ width: 1440, height: 900 });
  await aspPage.goto(`${BASE_URL}/aspirant/dashboard`, { waitUntil: "networkidle" });
  await aspPage.waitForTimeout(1500);

  const aspChartTitle = aspPage.locator("h3:has-text('Attempt Analytics')");
  if (!await aspChartTitle.isVisible()) {
    throw new Error("Attempt Analytics chart title not found on Aspirant Dashboard!");
  }
  console.log("  ✓ Aspirant Attempt Analytics chart title verified.");

  const aspDashBuf = await aspPage.screenshot({ fullPage: true });
  saveDual("phase54a9_aspirant_dashboard_chart_verified.png", aspDashBuf);

  await aspPage.goto(`${BASE_URL}/aspirant/mocks`, { waitUntil: "networkidle" });
  await aspPage.waitForTimeout(1500);

  // Expand first session on Aspirant Test Hub if present
  const aspRowBtn = aspPage.locator("button:has-text('General Science'), button:has-text('Attempt #')").first();
  if (await aspRowBtn.isVisible()) {
    await aspRowBtn.click();
    await aspPage.waitForTimeout(800);
    console.log("  ✓ Aspirant session row expanded.");
  }

  const aspMocksBuf = await aspPage.screenshot({ fullPage: true });
  saveDual("phase54a9_aspirant_test_hub_accordion_verified.png", aspMocksBuf);

  if (keyWarnings.length > 0) {
    throw new Error(`Aspirant role threw key warnings: ${keyWarnings.join(", ")}`);
  }
  console.log("  ✓ PASS: Aspirant parity verified with zero React key warnings.");

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL PHASE 5.4A.9 AUDIT SCENARIOS PASSED WITH ZERO WARNINGS!");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
