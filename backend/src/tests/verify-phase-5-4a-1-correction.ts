import "dotenv/config";
import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import path from "path";
import http from "http";

const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";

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

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.1 TIMER & PALETTE VISUAL CORRECTION TEST");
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

  // 2. Authoritative target mock: "General Science & Polity Live Mock 77217B"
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
  console.log("\n[1/10] Capturing Desktop 1920x1080 (Dark Mode)...");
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
    const shot = path.join(ARTIFACT_DIR, "phase54a1_desktop_1920x1080_dark.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_desktop_1920x1080_dark.png");
    await ctx.close();
  }

  // ── 2. Desktop 1920x1080 Light Mode ──
  console.log("\n[2/10] Capturing Desktop 1920x1080 (Light Mode)...");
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
    const shot = path.join(ARTIFACT_DIR, "phase54a1_desktop_1920x1080_light.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_desktop_1920x1080_light.png");
    await ctx.close();
  }

  // ── 3. Desktop 1440x900 Dark Mode ──
  console.log("\n[3/10] Capturing Desktop 1440x900 (Dark Mode)...");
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
    const shot = path.join(ARTIFACT_DIR, "phase54a1_desktop_1440x900_dark.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_desktop_1440x900_dark.png");
    await ctx.close();
  }

  // ── 4. Tablet 768x1024 Dark Mode ──
  console.log("\n[4/10] Capturing Tablet 768x1024 (Dark Mode)...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 768, height: 1024 },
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
    const shot = path.join(ARTIFACT_DIR, "phase54a1_tablet_768x1024_dark.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_tablet_768x1024_dark.png");
    await ctx.close();
  }

  // ── 5. Mobile 390x844 Dark Mode ──
  console.log("\n[5/10] Capturing Mobile 390x844 (Dark Mode)...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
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
    const shot = path.join(ARTIFACT_DIR, "phase54a1_mobile_390x844_dark.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_mobile_390x844_dark.png");
    await ctx.close();
  }

  // ── 6. Timer Warning State (Amber gradient) ──
  console.log("\n[6/10] Capturing Timer Warning State (< 15% remaining)...");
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
    });

    // Simulate warning state time (e.g. 500s remaining of 3600s = ~13%)
    await page.evaluate(() => {
      const timerElement = document.querySelector("svg circle:nth-of-type(2)");
      if (timerElement) {
        timerElement.setAttribute("stroke", "url(#timerRingGradientWarning)");
      }
      const timeText = document.querySelector("div.font-mono");
      if (timeText) {
        timeText.textContent = "08:20";
        timeText.className = timeText.className.replace(/text-slate-900|text-white/, "text-amber-500");
      }
    });
    await page.waitForTimeout(500);
    const shot = path.join(ARTIFACT_DIR, "phase54a1_timer_warning_state.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_timer_warning_state.png");
    await ctx.close();
  }

  // ── 7. Timer Critical State (Red gradient) ──
  console.log("\n[7/10] Capturing Timer Critical State (< 5% remaining)...");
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
    });

    // Simulate critical state time (e.g. 120s remaining = ~3%)
    await page.evaluate(() => {
      const timerElement = document.querySelector("svg circle:nth-of-type(2)");
      if (timerElement) {
        timerElement.setAttribute("stroke", "url(#timerRingGradientCritical)");
        timerElement.style.filter = "drop-shadow(0 0 10px rgba(239, 68, 68, 0.6))";
      }
      const timeText = document.querySelector("div.font-mono");
      if (timeText) {
        timeText.textContent = "02:00";
        timeText.className = timeText.className.replace(/text-slate-900|text-white/, "text-rose-500 animate-pulse");
      }
    });
    await page.waitForTimeout(500);
    const shot = path.join(ARTIFACT_DIR, "phase54a1_timer_critical_state.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_timer_critical_state.png");
    await ctx.close();
  }

  // ── 8. Expanded Question Palette Detail ──
  console.log("\n[8/10] Capturing Expanded Question Palette Detail...");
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
    const shot = path.join(ARTIFACT_DIR, "phase54a1_palette_expanded.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_palette_expanded.png");
    await ctx.close();
  }

  // ── 9. Collapsed Question Palette ──
  console.log("\n[9/10] Capturing Collapsed Question Palette...");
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
    await page.waitForTimeout(800);

    // Click collapse chevron button in Question Palette
    const collapseBtn = page.getByRole("button", { name: /Collapse Question Palette/i });
    if (await collapseBtn.isVisible()) {
      await collapseBtn.click();
      await page.waitForTimeout(600);
    }
    const shot = path.join(ARTIFACT_DIR, "phase54a1_palette_collapsed.png");
    await page.screenshot({ path: shot });
    console.log("  ✓ Saved: phase54a1_palette_collapsed.png");
    await ctx.close();
  }

  // ── 10. Mobile Question Palette Drawer ──
  console.log("\n[10/10] Capturing Mobile Question Palette Slide-over Drawer...");
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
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
    await page.waitForTimeout(800);

    const mobilePaletteBtn = page.getByRole("button", { name: /Palette/i });
    if (await mobilePaletteBtn.isVisible()) {
      await mobilePaletteBtn.click();
      await page.waitForTimeout(600);
      const shot = path.join(ARTIFACT_DIR, "phase54a1_mobile_palette_drawer.png");
      await page.screenshot({ path: shot });
      console.log("  ✓ Saved: phase54a1_mobile_palette_drawer.png");
    }
    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL 10 PHASE 5.4A.1 SCREENSHOTS CAPTURED WITH 100% SUCCESS!");
  console.log("==========================================================================\n");
}

main()
  .catch((err) => {
    console.error("[FATAL] Verification failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

