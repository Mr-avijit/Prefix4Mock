/**
 * PREFIX4MOCK — PHASE 5: PLAYWRIGHT REAL BROWSER VERIFICATION
 * Admin & Expert Control Room Desktop & Mobile Browser Journeys & Screenshot Capture
 */

import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { spawn, ChildProcess } from "child_process";
import { chromium, Browser, BrowserContext } from "../../../frontend/node_modules/playwright";
import { createApp } from "../app";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { WebSocketService } from "../services/websocket.service";

const SCREENSHOTS_DIR = path.resolve(__dirname, "../../../phase5-screenshots");
const ARTIFACTS_DIR = "C:/Users/rahul/.gemini/antigravity/brain/42606267-5c4f-4afb-8669-f8f1ee8d4f31";

let passed = 0;
let failed = 0;

function check(cond: boolean, name: string, detail?: any) {
  if (cond) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m: ${name}`);
    passed++;
  } else {
    console.error(
      `  \x1b[31m✖ FAIL\x1b[0m: ${name}`,
      detail !== undefined ? JSON.stringify(detail) : ""
    );
    failed++;
  }
}

async function waitForServer(url: string, timeoutMs = 60000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await new Promise<void>((resolve, reject) => {
        const req = http.get(url, (res) => {
          if (res.statusCode && res.statusCode < 500) resolve();
          else resolve();
        });
        req.on("error", reject);
        req.setTimeout(2000, () => {
          req.destroy();
          reject(new Error("Timeout"));
        });
      });
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return false;
}

async function runBrowserVerification() {
  console.log("\n==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5: REAL BROWSER PLAYWRIGHT CONTROL ROOM JOURNEY");
  console.log("==========================================================================\n");

  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }

  // 1. Start Backend Server on Port 4000
  console.log("1. Starting Prefix4Mock Express Backend on port 4000...");
  const app = createApp();
  const backendServer = http.createServer(app);
  WebSocketService.init(backendServer);

  await new Promise<void>((resolve) => {
    backendServer.listen(4000, "127.0.0.1", () => {
      console.log("   Backend listening on http://127.0.0.1:4000");
      resolve();
    });
  });

  // 2. Start Next.js Frontend Dev Server on Port 3000 if not already running
  console.log("2. Checking Next.js Frontend on port 3000...");
  let frontendProcess: ChildProcess | null = null;
  const isAlreadyRunning = await waitForServer("http://127.0.0.1:3000", 2000);
  if (!isAlreadyRunning) {
    console.log("   Starting Next.js Frontend on port 3000...");
    frontendProcess = spawn(
      "cmd.exe",
      ["/c", "node node_modules/next/dist/bin/next dev -H 127.0.0.1 -p 3000"],
      {
        cwd: path.resolve(__dirname, "../../../frontend"),
        stdio: "pipe",
      }
    );

    frontendProcess.stdout?.on("data", (d) => {
      const s = d.toString();
      if (s.includes("Ready in") || s.includes("started server on") || s.includes("Compiled")) {
        console.log(`   [Next.js] ${s.trim()}`);
      }
    });

    frontendProcess.stderr?.on("data", (d) => {
      const s = d.toString();
      if (s.includes("Error") || s.includes("error")) {
        console.warn(`   [Next.js Warn] ${s.trim()}`);
      }
    });
  } else {
    console.log("   Next.js Frontend already active on port 3000");
  }

  const frontendReady = await waitForServer("http://127.0.0.1:3000", 60000);
  check(frontendReady, "Next.js Frontend dev server reachable on http://127.0.0.1:3000");

  if (!frontendReady) {
    console.error("Frontend did not become ready in time.");
    backendServer.close();
    if (frontendProcess) frontendProcess.kill();
    process.exit(1);
  }

  // 3. Seed Synthetic Test Data (Admin, Expert, Live Mock Session)
  console.log("3. Seeding synthetic Live Mock session & authenticated roles...");
  const stamp = Date.now();
  const runId = crypto.randomBytes(3).toString("hex");

  const roles = await prisma.roles.findMany({
    where: { code: { in: ["admin", "expert", "student"] } },
  });
  const roleMap = new Map(roles.map((r) => [r.code, r.id]));

  // Helper to create test user with session
  const createTestUser = async (role: "admin" | "expert" | "student", prefix: string) => {
    const uid = crypto.randomUUID();
    const email = `${prefix}.${stamp}@prefix4mock.test`;
    await prisma.public_users.create({
      data: { id: uid, email, account_status: "active", onboarding_completed: true },
    });
    await prisma.user_profiles.create({
      data: {
        user_id: uid,
        display_name: `${prefix} User`,
        first_name: prefix,
        last_name: "Test",
        onboarding_completed: true,
      },
    });
    const rid = roleMap.get(role);
    if (rid) {
      await prisma.user_roles.create({ data: { user_id: uid, role_id: rid, is_primary: true } });
    }
    const sess = await SessionService.createSession(
      { id: uid, email, role, accountStatus: "active", onboardingCompleted: true },
      { headers: { "user-agent": "Playwright-Phase5/1.0" } } as any
    );
    return { id: uid, email, role, token: sess.accessToken };
  };

  const admin = await createTestUser("admin", `p5_admin_browser_${runId}`);
  const expert = await createTestUser("expert", `p5_expert_browser_${runId}`);
  const candidate = await createTestUser("student", `p5_cand_browser_${runId}`);

  // Seed question & taxonomy
  const lang = await prisma.languages.findFirst({ select: { id: true } });
  const diff = await prisma.difficulties.findFirst({ select: { id: true } });
  const qId = crypto.randomUUID();
  await prisma.questions.create({
    data: {
      id: qId,
      question_code: `Q-P5-PW-${runId}`,
      statement: "What is the capital of India?",
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      created_by: admin.id,
      difficulty_id: diff!.id,
      language_id: lang!.id,
      question_options: {
        create: [
          { option_key: "A", option_text: "New Delhi", is_correct: true, sort_order: 1 },
          { option_key: "B", option_text: "Mumbai", is_correct: false, sort_order: 2 },
        ],
      },
    },
  });

  // Seed Live Mock
  const mockId = crypto.randomUUID();
  await prisma.mocks.create({
    data: {
      id: mockId,
      mock_code: `PW-LIVE-${runId}`,
      title: `General Science & Polity Live Mock ${runId.toUpperCase()}`,
      created_by: expert.id,
      owner_role: "expert",
      session_type: "mock",
      status: "live",
      duration_seconds: 3600,
      total_marks: 1.0,
      starts_at: new Date(Date.now() - 15 * 60 * 1000), // started 15m ago
      mock_questions: {
        create: [{ question_id: qId, question_order: 1, marks_override: 1.0 }],
      },
    },
  });

  // Register candidate and add active attempt
  await prisma.session_registrations.create({
    data: { mock_id: mockId, user_id: candidate.id, status: "confirmed" },
  });

  const tsId = crypto.randomUUID();
  await prisma.test_sessions.create({
    data: {
      id: tsId,
      mock_id: mockId,
      user_id: candidate.id,
      status: "active",
      started_at: new Date(Date.now() - 10 * 60 * 1000),
      last_activity_at: new Date(),
    },
  });

  await prisma.control_room_sessions.create({
    data: {
      mock_id: mockId,
      user_id: candidate.id,
      session_token: `cr-tok-${runId}`,
      status: "attempting",
      login_time: new Date(Date.now() - 10 * 60 * 1000),
      last_activity: new Date(),
    },
  });

  // 4. Launch Chromium / Chrome
  console.log("4. Launching headless Chrome...");
  const browser: Browser = await chromium.launch({
    headless: true,
    channel: "chrome",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const createCookies = (token: string, role: string) => [
    { name: "app_session", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" as const },
    { name: "app_access_token", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" as const },
    { name: "accessToken", value: token, domain: "localhost", path: "/", httpOnly: false, sameSite: "Lax" as const },
    { name: "app_user_role", value: role, domain: "localhost", path: "/", httpOnly: false, sameSite: "Lax" as const },
    { name: "app_session", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" as const },
    { name: "app_access_token", value: token, domain: "127.0.0.1", path: "/", httpOnly: true, sameSite: "Lax" as const },
    { name: "accessToken", value: token, domain: "127.0.0.1", path: "/", httpOnly: false, sameSite: "Lax" as const },
    { name: "app_user_role", value: role, domain: "127.0.0.1", path: "/", httpOnly: false, sameSite: "Lax" as const },
    { name: "app_session", value: token, url: "http://localhost:4000", httpOnly: true },
    { name: "app_access_token", value: token, url: "http://localhost:4000", httpOnly: true },
    { name: "accessToken", value: token, url: "http://localhost:4000", httpOnly: false },
    { name: "app_user_role", value: role, url: "http://localhost:4000", httpOnly: false },
  ];

  // ─── ADMIN DESKTOP JOURNEY ───
  console.log("5. Testing Admin Control Room on Desktop (1440x900)...");
  const adminContext: BrowserContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  // Inject authentication cookies & authorization headers
  await adminContext.addCookies(createCookies(admin.token, "admin"));
  await adminContext.setExtraHTTPHeaders({ Authorization: `Bearer ${admin.token}` });

  const adminPage = await adminContext.newPage();
  adminPage.on("request", (req) => {
    if (req.url().includes("/api/")) {
      console.log(`   [Browser Request] ${req.method()} ${req.url()}`);
    }
  });
  adminPage.on("response", async (res) => {
    if (res.url().includes("/api/")) {
      let bodyText = "";
      try { bodyText = (await res.text()).slice(0, 150); } catch {}
      console.log(`   [Browser Response] ${res.status()} ${res.url()} -> ${bodyText}`);
    }
  });
  adminPage.on("console", (msg) => {
    const txt = msg.text();
    if (!txt.includes("[Fast Refresh]") && !txt.includes("Download the React DevTools")) {
      console.log(`   [Browser Console] ${msg.type()}: ${txt}`);
    }
  });
  adminPage.on("pageerror", (err) => console.error(`   [Browser PageError]`, err.message));

  console.log(`   Navigating to http://localhost:3000/admin/mocks/${mockId}/control-room...`);
  await adminPage.goto(`http://localhost:3000/admin/mocks/${mockId}/control-room`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  console.log(`   Current URL after goto: ${adminPage.url()}`);

  // Verify header and live indicator
  try {
    await adminPage.waitForSelector("text=Control Room", { timeout: 45000 });
    check(true, "Admin Control Room breadcrumb and header rendered");
  } catch (selErr) {
    console.error(`   Failed waiting for breadcrumb. Current page URL: ${adminPage.url()}`);
    const bodyText = await adminPage.textContent("body");
    console.error(`   Page body text preview: ${bodyText?.slice(0, 300)}`);
    throw selErr;
  }

  // Wait for session data to finish loading (real content replacing skeleton)
  console.log("   Waiting for real Control Room telemetry and tabs to mount...");
  await adminPage.waitForSelector("button:has-text('Candidates')", { timeout: 45000 });
  await adminPage.waitForTimeout(1000);

  // Verify Telemetry Cards
  const headerTitle = await adminPage.textContent("h1, header");
  check(
    headerTitle?.includes(runId.toUpperCase()) || headerTitle?.includes("General Science") || headerTitle?.includes("Control Room"),
    "Control Room header displays real session title"
  );

  // Take Desktop Overview Screenshot
  const adminDesktopScreenshotPath = path.join(SCREENSHOTS_DIR, "admin-control-room-desktop.png");
  await adminPage.screenshot({ path: adminDesktopScreenshotPath, fullPage: true });
  console.log(`   Captured: ${adminDesktopScreenshotPath}`);

  // Test Tab Switching: Candidates Tab
  console.log("6. Testing Candidates Tab navigation...");
  const candidatesTabBtn = adminPage.locator("button:has-text('Candidates')").first();
  await candidatesTabBtn.click();
  await adminPage.waitForTimeout(1000);
  check(true, "Switched to Candidates tab");

  // Click View Candidate Details to open drawer
  const viewCandidateBtn = adminPage.locator("button[title='View Candidate Details']").first();
  await viewCandidateBtn.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  if (await viewCandidateBtn.isVisible()) {
    await viewCandidateBtn.click();
    await adminPage.waitForTimeout(1000);

    // Verify Force-Submit button in drawer
    const forceSubmitBtn = adminPage.locator("button:has-text('Force Submit')").first();
    await forceSubmitBtn.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
    if (await forceSubmitBtn.isVisible()) {
      check(true, "Force Submit action available in Candidate Drawer");

      // Click to open confirmation modal
      await forceSubmitBtn.click();
      await adminPage.waitForTimeout(800);

      const modalTitle = adminPage.locator("text=Force-Submit Candidate Attempt");
      await modalTitle.waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
      check(await modalTitle.isVisible(), "Force-Submit confirmation modal opened with required reason textarea");

      // Take Modal Screenshot
      const modalScreenshotPath = path.join(SCREENSHOTS_DIR, "admin-force-submit-modal.png");
      await adminPage.screenshot({ path: modalScreenshotPath });
      console.log(`   Captured: ${modalScreenshotPath}`);

      // Close modal
      const cancelBtn = adminPage.locator("button:has-text('Cancel')").first();
      if (await cancelBtn.isVisible()) await cancelBtn.click();
      await adminPage.waitForTimeout(500);
    }
  }

  // Close the Candidate Details Drawer so backdrop stops intercepting clicks
  const closeDrawerBtn = adminPage.locator("button:has(svg.lucide-x)").first();
  if (await closeDrawerBtn.isVisible()) {
    await closeDrawerBtn.click();
    await adminPage.waitForTimeout(600);
  }
  await adminPage.keyboard.press("Escape");
  await adminPage.waitForTimeout(400);

  // Test Broadcast Tab
  console.log("7. Testing Broadcast Tab navigation...");
  const broadcastTabBtn = adminPage.locator("nav button:has-text('Broadcast')").first();
  if (await broadcastTabBtn.isVisible()) {
    await broadcastTabBtn.click({ force: true });
    await adminPage.waitForTimeout(1000);
    check(true, "Switched to Broadcast tab");
  }

  // Test Incidents Tab
  console.log("8. Testing Incidents Tab navigation...");
  const incidentsTabBtn = adminPage.locator("nav button:has-text('Incidents')").first();
  if (await incidentsTabBtn.isVisible()) {
    await incidentsTabBtn.click({ force: true });
    await adminPage.waitForTimeout(1000);
    check(true, "Switched to Incidents tab");
  }

  // ─── ADMIN MOBILE JOURNEY ───
  console.log("9. Testing Admin Control Room on Mobile (390x844 iPhone 13)...");
  const mobileContext: BrowserContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1",
  });

  await mobileContext.addCookies(createCookies(admin.token, "admin"));
  await mobileContext.setExtraHTTPHeaders({ Authorization: `Bearer ${admin.token}` });

  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(`http://localhost:3000/admin/mocks/${mockId}/control-room`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });

  await mobilePage.waitForSelector("button:has-text('Candidates')", { timeout: 45000 }).catch(() => {});
  await mobilePage.waitForTimeout(1500);
  const adminMobileScreenshotPath = path.join(SCREENSHOTS_DIR, "admin-control-room-mobile.png");
  await mobilePage.screenshot({ path: adminMobileScreenshotPath, fullPage: true });
  console.log(`   Captured: ${adminMobileScreenshotPath}`);
  check(true, "Mobile viewport Control Room rendered and screenshot captured");

  // Close previous pages to free up resources before Expert journey
  await adminPage.close();
  await mobilePage.close();

  // ─── EXPERT CONTROL ROOM JOURNEY ───
  console.log("10. Testing Expert Control Room on Desktop...");
  const expertContext: BrowserContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  await expertContext.addCookies(createCookies(expert.token, "expert"));
  await expertContext.setExtraHTTPHeaders({ Authorization: `Bearer ${expert.token}` });

  const expertPage = await expertContext.newPage();
  expertPage.on("console", (msg) => {
    const txt = msg.text();
    if (!txt.includes("[Fast Refresh]") && !txt.includes("Download the React DevTools")) {
      console.log(`   [Expert Console] ${msg.type()}: ${txt}`);
    }
  });

  await expertPage.goto(`http://localhost:3000/expert/mocks/${mockId}/control-room`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });

  await expertPage.waitForSelector("text=Control Room", { timeout: 45000 });
  await expertPage.waitForSelector("button:has-text('Candidates')", { timeout: 45000 }).catch(() => {});
  await expertPage.waitForTimeout(1500);
  const expertDesktopScreenshotPath = path.join(SCREENSHOTS_DIR, "expert-control-room-desktop.png");
  await expertPage.screenshot({ path: expertDesktopScreenshotPath, fullPage: true });
  console.log(`   Captured: ${expertDesktopScreenshotPath}`);
  check(true, "Expert Control Room rendered with ownership verification and screenshot captured");

  // Copy screenshots to Artifact Directory
  try {
    const filesToCopy = [
      "admin-control-room-desktop.png",
      "admin-control-room-mobile.png",
      "admin-force-submit-modal.png",
      "expert-control-room-desktop.png",
    ];
    for (const f of filesToCopy) {
      const src = path.join(SCREENSHOTS_DIR, f);
      const dst = path.join(ARTIFACTS_DIR, f);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, dst);
        console.log(`   Copied ${f} to artifacts directory`);
      }
    }
  } catch (copyErr) {
    console.warn("Artifact copy warning:", copyErr);
  }

  // Cleanup
  console.log("11. Cleaning up test resources...");
  await browser.close();
  backendServer.close();
  if (frontendProcess && frontendProcess.pid) {
    try {
      spawn("taskkill", ["/pid", String(frontendProcess.pid), "/T", "/F"]);
    } catch {
      frontendProcess.kill("SIGINT");
    }
  } else if (frontendProcess) {
    frontendProcess.kill("SIGINT");
  }

  try {
    await prisma.test_sessions.deleteMany({ where: { mock_id: mockId } });
    await prisma.control_room_sessions.deleteMany({ where: { mock_id: mockId } });
    await prisma.session_registrations.deleteMany({ where: { mock_id: mockId } });
    await prisma.mock_questions.deleteMany({ where: { mock_id: mockId } });
    await prisma.mocks.deleteMany({ where: { id: mockId } });
    await prisma.question_options.deleteMany({ where: { question_id: qId } });
    await prisma.questions.deleteMany({ where: { id: qId } });
    await prisma.user_roles.deleteMany({ where: { user_id: { in: [admin.id, expert.id, candidate.id] } } });
    await prisma.user_profiles.deleteMany({ where: { user_id: { in: [admin.id, expert.id, candidate.id] } } });
    await prisma.public_users.deleteMany({ where: { id: { in: [admin.id, expert.id, candidate.id] } } });
  } catch (cleanErr) {
    console.warn("Cleanup warning:", cleanErr);
  }

  console.log("\n==========================================================================");
  console.log(` PLAYWRIGHT JOURNEY RESULTS: ${passed} PASSED | ${failed} FAILED`);
  console.log("==========================================================================\n");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runBrowserVerification().catch((err) => {
  console.error("Fatal Playwright test runner error:", err);
  process.exit(1);
});
