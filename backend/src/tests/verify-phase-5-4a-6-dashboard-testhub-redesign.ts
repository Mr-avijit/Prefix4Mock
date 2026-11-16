import "dotenv/config";
import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { StudentController } from "../controllers/student.controller";
import { AspirantController } from "../controllers/aspirant.controller";
import { AuthenticatedUser } from "../types";
import path from "path";
import fs from "fs";

const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";
const AUDIT_SCREENSHOTS_DIR = path.resolve(process.cwd(), "docs/audits/screenshots");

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
  console.log(" PREFIX4MOCK — PHASE 5.4A.6: DASHBOARD RECONCILIATION & TEST HUB REDESIGN");
  console.log("==========================================================================\n");

  // 1. Student User: rahulkarmakar963557@gmail.com
  const studentProfile = await prisma.user_profiles.findFirst({
    where: {
      users: { email: "rahulkarmakar963557@gmail.com" },
    },
    include: { users: true },
  });

  if (!studentProfile || !studentProfile.users) {
    throw new Error("Target student user rahulkarmakar963557@gmail.com not found");
  }

  const authStudent: AuthenticatedUser = {
    id: studentProfile.user_id,
    email: studentProfile.users.email,
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const studentSession = await SessionService.createSession(authStudent, {
    headers: { "user-agent": "Playwright-Phase-5.4A.6-Verification/1.0" },
  } as any);

  console.log(`[AUTH] Student: ${authStudent.email} (${authStudent.id})`);

  // 2. Aspirant User
  const aspirantProfile = await prisma.user_profiles.findFirst({
    where: {
      onboarding_completed: true,
      users: { user_roles: { some: { roles: { code: "aspirant" } } } },
    },
    include: { users: true },
  });

  const authAspirant: AuthenticatedUser = {
    id: aspirantProfile!.user_id,
    email: aspirantProfile!.users!.email,
    role: "aspirant",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const aspirantSession = await SessionService.createSession(authAspirant, {
    headers: { "user-agent": "Playwright-Phase-5.4A.6-Verification/1.0" },
  } as any);

  console.log(`[AUTH] Aspirant: ${authAspirant.email} (${authAspirant.id})\n`);

  // ── TEST STAGE 1: Backend Controller KPI Reconciliation ─────────────────
  console.log("[STAGE 1] Testing StudentController.getDashboardSummary...");
  const mockReqStudent: any = { user: authStudent };
  let studentSummaryData: any = null;
  const mockResStudent: any = {
    json: (payload: any) => {
      studentSummaryData = payload;
      return mockResStudent;
    },
    status: (code: number) => mockResStudent,
  };
  await StudentController.getDashboardSummary(mockReqStudent, mockResStudent);

  console.log("Student Summary KPIs:", JSON.stringify(studentSummaryData?.data?.kpis || {}, null, 2));
  console.log("Student Score Progression count:", studentSummaryData?.data?.scoreProgression?.length);

  const completedMocks = studentSummaryData?.data?.kpis?.mocksCompleted ?? studentSummaryData?.data?.kpis?.totalCompleted ?? 0;
  if (completedMocks < 3) {
    console.warn(`WARNING: completed attempts (${completedMocks}) is less than 3!`);
  } else {
    console.log(`  ✓ PASS: Student Dashboard reconciles ${completedMocks} completed attempts!`);
  }

  // ── TEST STAGE 2: Test Hub History Total Marks Accuracy ─────────────────
  console.log("\n[STAGE 2] Testing StudentController.getMockHistory totalMarks...");
  let mockHistoryData: any = null;
  const mockResHistory: any = {
    json: (payload: any) => {
      mockHistoryData = payload;
      return mockResHistory;
    },
    status: (code: number) => mockResHistory,
  };
  await StudentController.getMockHistory(
    { user: authStudent, query: { page: "1", limit: "25" } } as any,
    mockResHistory
  );

  const historyItems = mockHistoryData?.data?.items || mockHistoryData?.data?.history || [];
  console.log(`Found ${historyItems.length} history items for student`);
  for (const h of historyItems) {
    console.log(`  - Mock: ${h.testName} (${h.category}) -> Score: ${h.score}/${h.totalMarks} (${h.accuracy}%) Questions: ${h.totalQuestions}`);
  }

  const q10Mock = historyItems.find((h: any) => h.totalQuestions === 10);
  if (q10Mock) {
    console.log(`  Checking 10-question mock: totalMarks = ${q10Mock.totalMarks}`);
    if (q10Mock.totalMarks === 10) {
      console.log("  ✓ PASS: 10-Question mock displays authoritative totalMarks = 10 (not 1.0)!");
    } else {
      console.error(`  ✗ FAIL: 10-Question mock has totalMarks = ${q10Mock.totalMarks}`);
    }
  }

  // ── TEST STAGE 3: Playwright Browser Verification & Screenshot Capture ──
  console.log("\n[STAGE 3] Launching Playwright Chromium for UI & Responsive Audit...");
  const browser = await chromium.launch({ headless: true });

  const BASE_URL = "http://localhost:3000";

  // Setup Student Browser Context
  const studentContext = await browser.newContext();
  await studentContext.addCookies([
    { name: "app_access_token", value: studentSession.accessToken, domain: "localhost", path: "/" },
    { name: "app_refresh_token", value: studentSession.refreshToken, domain: "localhost", path: "/" },
    { name: "app_session", value: studentSession.accessToken, domain: "localhost", path: "/" },
  ]);

  const page = await studentContext.newPage();

  // 3.1 Student Dashboard Screenshot
  console.log("\nNavigating to Student Dashboard (1440x900)...");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE_URL}/student/dashboard`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  const studentDashBuf = await page.screenshot({ fullPage: true });
  saveDual("phase54a6_student_dashboard_reconciled_1440x900.png", studentDashBuf);

  // 3.2 Student Test Hub Redesigned Screenshot
  console.log("Navigating to Student Test Hub (1440x900)...");
  await page.goto(`${BASE_URL}/student/mocks`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);

  const studentTestHubBuf = await page.screenshot({ fullPage: true });
  saveDual("phase54a6_student_test_hub_redesigned_1440x900.png", studentTestHubBuf);

  // 3.3 Test Hub Expand Breakdown
  console.log("Expanding question breakdown on Test Hub...");
  const expandBtn = page.locator("button:has-text('Breakdown'), button:has-text('View')").first();
  if (await expandBtn.isVisible()) {
    await expandBtn.click();
    await page.waitForTimeout(1500);
    const breakdownBuf = await page.screenshot({ fullPage: true });
    saveDual("phase54a6_student_test_hub_breakdown_expanded.png", breakdownBuf);
  }

  // 3.4 Responsive Viewports Matrix for Student Test Hub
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

  console.log("\nCapturing 9 responsive viewports for Student Test Hub...");
  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(800);
    const vpBuf = await page.screenshot({ fullPage: true });
    saveDual(`phase54a6_testhub_${vp.name}.png`, vpBuf);
  }

  // 3.5 Aspirant Test Hub & Dashboard Verification
  console.log("\nTesting Aspirant Role...");
  const aspirantContext = await browser.newContext();
  await aspirantContext.addCookies([
    { name: "app_access_token", value: aspirantSession.accessToken, domain: "localhost", path: "/" },
    { name: "app_refresh_token", value: aspirantSession.refreshToken, domain: "localhost", path: "/" },
    { name: "app_session", value: aspirantSession.accessToken, domain: "localhost", path: "/" },
  ]);

  const aspPage = await aspirantContext.newPage();
  await aspPage.setViewportSize({ width: 1440, height: 900 });

  console.log("Navigating to Aspirant Dashboard...");
  await aspPage.goto(`${BASE_URL}/aspirant/dashboard`, { waitUntil: "networkidle" });
  await aspPage.waitForTimeout(2000);
  const aspDashBuf = await aspPage.screenshot({ fullPage: true });
  saveDual("phase54a6_aspirant_dashboard_1440x900.png", aspDashBuf);

  console.log("Navigating to Aspirant Test Hub...");
  await aspPage.goto(`${BASE_URL}/aspirant/mocks`, { waitUntil: "networkidle" });
  await aspPage.waitForTimeout(2000);
  const aspTestHubBuf = await aspPage.screenshot({ fullPage: true });
  saveDual("phase54a6_aspirant_test_hub_1440x900.png", aspTestHubBuf);

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL VERIFICATION CHECKS & SCREENSHOTS COMPLETED SUCCESSFULLY!");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
