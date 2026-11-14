import "dotenv/config";
import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import path from "path";
import fs from "fs";
import http from "http";

const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";
const AUDIT_SCREENSHOTS_DIR = path.resolve(process.cwd(), "../docs/audits/screenshots");

async function apiRequest(
  urlStr: string,
  method: string,
  token?: string,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    let rawPayload: string | undefined;
    if (body !== undefined) {
      rawPayload = JSON.stringify(body);
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = String(Buffer.byteLength(rawPayload));
    } else if (method === "POST" || method === "PUT") {
      headers["Content-Length"] = "0";
    }

    const req = http.request(url, { method, headers }, (res) => {
      let raw = "";
      res.on("data", (chunk) => (raw += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode || 500, body: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode || 500, body: raw });
        }
      });
    });
    req.on("error", reject);
    if (rawPayload) req.write(rawPayload);
    req.end();
  });
}

function saveDual(filename: string, buf: Buffer) {
  // 1. Artifact dir
  const p1 = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(p1, buf);
  console.log(`  ✓ Artifact: ${filename}`);

  // 2. Project docs/audits/screenshots dir
  if (!fs.existsSync(AUDIT_SCREENSHOTS_DIR)) {
    fs.mkdirSync(AUDIT_SCREENSHOTS_DIR, { recursive: true });
  }
  const p2 = path.join(AUDIT_SCREENSHOTS_DIR, filename);
  fs.writeFileSync(p2, buf);
  console.log(`  ✓ Audit Doc: docs/audits/screenshots/${filename}`);
}

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.2 DESKTOP UI FINAL POLISH TEST");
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

  const authUser: AuthenticatedUser = {
    id: profile.user_id,
    email: profile.users.email,
    role: "student",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const session = await SessionService.createSession(authUser, {
    headers: { "user-agent": "Playwright-Verification/1.0" },
  } as any);

  const accessToken = session.accessToken;
  console.log(`[AUTH] Authenticated as Student: ${authUser.email}`);

  // 2. Target mock: "General Science & Polity Live Mock 77217B"
  const TARGET_MOCK_ID = "73b3ed25-0c95-4442-b0b7-fb6a17c8720b";
  const targetMock = await prisma.mocks.findUnique({
    where: { id: TARGET_MOCK_ID },
  });

  if (!targetMock) {
    throw new Error("Target mock 77217B not found in database.");
  }

  // Ensure active session exists with future expiry
  let testSession = await prisma.test_sessions.findFirst({
    where: {
      mock_id: TARGET_MOCK_ID,
      user_id: profile.user_id,
      status: { in: ["active", "created", "paused"] },
    },
    orderBy: { created_at: "desc" },
  });

  if (!testSession) {
    const startRes = await apiRequest("http://localhost:4000/api/student/mocks/start", "POST", accessToken, {
      mockId: TARGET_MOCK_ID,
    });
    const sId = startRes.body.sessionId || startRes.body.session?.id || startRes.body.data?.session?.id;
    testSession = await prisma.test_sessions.findUnique({ where: { id: sId } });
  }

  const activeSessionId = testSession!.id;

  // Refresh active session expiry for test runs
  await prisma.test_sessions.update({
    where: { id: activeSessionId },
    data: {
      status: "active",
      expires_at: new Date(Date.now() + 3600 * 1000),
    },
  });

  console.log(`[SESSION] Active session ID: ${activeSessionId}`);

  // 3. Launch Playwright
  const browser = await chromium.launch({ headless: true });
  const executeUrl = `http://localhost:3000/student/dashboard/execute/${activeSessionId}`;

  // ── 1. Desktop 1920x1080 Dark Mode ──
  console.log("\n[1/8] Capturing Desktop 1920x1080 (Dark Mode)...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    await page.waitForTimeout(1000);

    // Answer Q1 if not answered so we have Answered count >= 1
    const optionB = page.locator("button:has-text('New Delhi')").first();
    if (await optionB.isVisible()) {
      await optionB.click();
      await page.waitForTimeout(500);
    }

    const buf = await page.screenshot();
    saveDual("phase54a2_desktop_1920x1080_dark.png", buf);
    await ctx.close();
  }

  // ── 2. Desktop 1920x1080 Light Mode ──
  console.log("\n[2/8] Capturing Desktop 1920x1080 (Light Mode)...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    });
    await page.waitForTimeout(1000);

    const buf = await page.screenshot();
    saveDual("phase54a2_desktop_1920x1080_light.png", buf);
    await ctx.close();
  }

  // ── 3. Desktop 1600x900 Dark Mode ──
  console.log("\n[3/8] Capturing Desktop 1600x900 (Dark Mode)...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 1600, height: 900 },
    });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    await page.waitForTimeout(1000);

    const buf = await page.screenshot();
    saveDual("phase54a2_desktop_1600x900_dark.png", buf);
    await ctx.close();
  }

  // ── 4. Desktop 1440x900 Dark Mode ──
  console.log("\n[4/8] Capturing Desktop 1440x900 (Dark Mode)...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    await page.waitForTimeout(1000);

    const buf = await page.screenshot();
    saveDual("phase54a2_desktop_1440x900_dark.png", buf);
    await ctx.close();
  }

  // ── Focused Component Captures at 1920x1080 ──
  console.log("\nCapturing Focused Component Detail Shots...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
    });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    await page.waitForTimeout(1000);

    // ── 5. Question Palette 2x2 Filter ──
    console.log("[5/8] Capturing Question Palette 2x2 Filter Detail...");
    const filterSection = page.locator("div.space-y-1\\.5.select-none").first();
    if (await filterSection.isVisible()) {
      const buf = await filterSection.screenshot();
      saveDual("phase54a2_palette_2x2_filter.png", buf);
    } else {
      console.warn("  ! filterSection locator not matched");
    }

    // ── 6. Summary 3+2 Grid ──
    console.log("[6/8] Capturing Question Palette Summary 3+2 Grid Detail...");
    const summarySection = page.locator("div.space-y-2:has-text('Summary')").first();
    if (await summarySection.isVisible()) {
      const buf = await summarySection.screenshot();
      saveDual("phase54a2_palette_3plus2_summary.png", buf);
    } else {
      console.warn("  ! summarySection locator not matched");
    }

    // ── 7. Legend Refinement ──
    console.log("[7/8] Capturing Question Palette Legend Detail...");
    const legendSection = page.locator("div.space-y-2:has-text('Legend')").first();
    if (await legendSection.isVisible()) {
      const buf = await legendSection.screenshot();
      saveDual("phase54a2_palette_legend.png", buf);
    } else {
      console.warn("  ! legendSection locator not matched");
    }

    // ── 8. Question Workspace & Options Grid ──
    console.log("[8/8] Capturing Question Workspace & Options Detail...");
    const questionCard = page.locator("div.rounded-2xl.border.border-slate-200.dark\\:border-\\[\\#1C2B4A\\]").first();
    if (await questionCard.isVisible()) {
      const buf = await questionCard.screenshot();
      saveDual("phase54a2_workspace_options.png", buf);
    } else {
      console.warn("  ! questionCard locator not matched");
    }

    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" PHASE 5.4A.2 VERIFICATION CAPTURE COMPLETED SUCCESSFULLY");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});

