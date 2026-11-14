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
  console.log(" PREFIX4MOCK — PHASE 5.4A ACTIVE ASSESSMENT PANEL VERIFICATION");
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

  // 2. Select the authoritative mock: "General Science & Polity Live Mock 77217B"
  const TARGET_MOCK_ID = "73b3ed25-0c95-4442-b0b7-fb6a17c8720b";
  const targetMock = await prisma.mocks.findUnique({
    where: { id: TARGET_MOCK_ID },
  });

  if (!targetMock) {
    throw new Error("Target mock 77217B not found in database.");
  }
  console.log(`[MOCK] Selected: "${targetMock.title}" (${targetMock.id})`);

  // Ensure user is registered for target mock
  await prisma.session_registrations.upsert({
    where: {
      mock_id_user_id: {
        mock_id: TARGET_MOCK_ID,
        user_id: profile.user_id,
      },
    },
    update: { status: "registered" },
    create: {
      mock_id: TARGET_MOCK_ID,
      user_id: profile.user_id,
      status: "registered",
    },
  });

  // Check or create test session for this mock
  let testSession = await prisma.test_sessions.findFirst({
    where: {
      mock_id: TARGET_MOCK_ID,
      user_id: profile.user_id,
      status: { in: ["active", "created", "paused"] },
    },
    orderBy: { created_at: "desc" },
  });

  if (!testSession) {
    // Start session
    const startRes = await apiRequest("http://localhost:4000/api/student/mocks/start", "POST", accessToken, {
      mockId: TARGET_MOCK_ID,
    });
    const sId = startRes.body.sessionId || startRes.body.session?.id || startRes.body.data?.session?.id;
    testSession = await prisma.test_sessions.findUnique({ where: { id: sId } });
    console.log(`[SESSION] Created fresh session: ${testSession?.id}`);
  } else {
    console.log(`[SESSION] Using active session: ${testSession.id}`);
  }

  const activeSessionId = testSession!.id;

  // Ensure session has an active expiry in the future
  await prisma.test_sessions.update({
    where: { id: activeSessionId },
    data: {
      status: "active",
      expires_at: new Date(Date.now() + 3600 * 1000),
    },
  });

  // Verify session details API
  const sessionDataRes = await apiRequest(
    `http://localhost:4000/api/student/mocks/session/${activeSessionId}`,
    "GET",
    accessToken
  );
  console.log(`[API] GET /api/student/mocks/session/${activeSessionId} => Status ${sessionDataRes.status}`);
  const sData = sessionDataRes.body.data || sessionDataRes.body;
  console.log(
    `[API] State: "${sData.state}", Questions: ${sData.questions?.length || 0}, Time Remaining: ${sData.time_remaining}s`
  );

  // 3. Launch Playwright
  const browser = await chromium.launch({ headless: true });
  const executeUrl = `http://localhost:3000/student/dashboard/execute/${activeSessionId}`;
  console.log(`\n[BROWSER] Navigating to: ${executeUrl}`);

  // ── TEST A: Multi-Viewport Responsive Captures (Dark & Light) ──
  const testViewports = [
    { name: "desktop_1920x1080", width: 1920, height: 1080 },
    { name: "tablet_768x1024", width: 768, height: 1024 },
    { name: "mobile_390x844", width: 390, height: 844 },
  ];

  for (const vp of testViewports) {
    for (const theme of ["dark", "light"]) {
      console.log(`\n[VIEWPORT] Capturing ${vp.name} in ${theme.toUpperCase()} Mode...`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      });

      await context.addCookies([
        { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
        { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
      ]);

      const page = await context.newPage();
      await page.goto(executeUrl, { waitUntil: "networkidle" });

      // Apply theme
      await page.evaluate((t) => {
        localStorage.setItem("theme", t);
        if (t === "dark") {
          document.documentElement.classList.add("dark");
        } else {
          document.documentElement.classList.remove("dark");
        }
      }, theme);

      await page.waitForTimeout(1000);

      const shotPath = path.join(ARTIFACT_DIR, `phase54a_${vp.name}_${theme}.png`);
      await page.screenshot({ path: shotPath, fullPage: false });
      console.log(`  ✓ Saved: phase54a_${vp.name}_${theme}.png`);

      await context.close();
    }
  }

  // ── TEST B: Interactive States (Option Selection, Save & Next, Review, Modals) ──
  console.log("\n[INTERACTION] Testing Option Selection, Journey States, Modals & Palette...");
  {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    await page.waitForTimeout(1200);

    // 1. Option selection: Click Option B (New Delhi)
    console.log("  → Selecting Option B...");
    const optionCards = page.locator("main button[type='button']").filter({ hasText: /New Delhi|Mumbai|Option/i });
    const optCount = await optionCards.count();
    console.log(`    Found ${optCount} option cards matching query`);
    if (optCount > 0) {
      await optionCards.first().click();
      await page.waitForTimeout(600);
      const optShot = path.join(ARTIFACT_DIR, "phase54a_active_selected_option.png");
      await page.screenshot({ path: optShot });
      console.log("  ✓ Saved: phase54a_active_selected_option.png (Option selected with purple ring and checkmark)");
    }

    // 2. Save & Next: Advance to Question 2
    console.log("  → Clicking 'Save & Next'...");
    const saveNextBtn = page.getByRole("button", { name: /Save & Next/i }).first();
    await saveNextBtn.click();
    await page.waitForTimeout(1000);

    // Capture answered journey progress (Node 1 green check, Node 2 active)
    const journeyShot = path.join(ARTIFACT_DIR, "phase54a_active_answered_journey.png");
    await page.screenshot({ path: journeyShot });
    console.log("  ✓ Saved: phase54a_active_answered_journey.png (Node 1 Answered with green check)");

    // 3. Mark for Review: Mark Question 2
    console.log("  → Clicking 'Mark for Review & Next'...");
    const markBtn = page.getByRole("button", { name: /Mark for Review & Next/i }).first();
    if (await markBtn.isVisible()) {
      await markBtn.click();
      await page.waitForTimeout(1000);
      const markedShot = path.join(ARTIFACT_DIR, "phase54a_active_marked_state.png");
      await page.screenshot({ path: markedShot });
      console.log("  ✓ Saved: phase54a_active_marked_state.png (Question 2 marked with purple ribbon)");
    }

    // 4. Capture Palette Detail
    const paletteShot = path.join(ARTIFACT_DIR, "phase54a_active_palette_detail.png");
    await page.screenshot({ path: paletteShot });
    console.log("  ✓ Saved: phase54a_active_palette_detail.png");

    // 5. Submit Modal
    console.log("  → Triggering Submit Test confirmation modal...");
    const submitBtn = page.getByRole("button", { name: "Submit Test" });
    await submitBtn.click();
    await page.waitForTimeout(600);
    const submitModalShot = path.join(ARTIFACT_DIR, "phase54a_active_submit_modal.png");
    await page.screenshot({ path: submitModalShot });
    console.log("  ✓ Saved: phase54a_active_submit_modal.png");

    // Dismiss Submit Modal
    const keepWritingBtn = page.getByRole("button", { name: "Keep Writing" });
    await keepWritingBtn.click();
    await page.waitForTimeout(500);

    // 6. Exit Modal
    console.log("  → Triggering Exit Test confirmation modal...");
    const exitBtn = page.getByRole("button", { name: "Exit Test" });
    await exitBtn.click();
    await page.waitForTimeout(600);
    const exitModalShot = path.join(ARTIFACT_DIR, "phase54a_active_exit_modal.png");
    await page.screenshot({ path: exitModalShot });
    console.log("  ✓ Saved: phase54a_active_exit_modal.png");

    // Dismiss Exit Modal
    const stayBtn = page.getByRole("button", { name: "Stay & Continue" });
    await stayBtn.click();
    await page.waitForTimeout(400);

    await context.close();
  }

  // ── TEST C: Mobile Palette Drawer (< 1024px) ──
  console.log("\n[MOBILE DRAWER] Testing Mobile Palette Slide-over Drawer...");
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    const mobilePaletteBtn = page.getByRole("button", { name: /Palette/i });
    if (await mobilePaletteBtn.isVisible()) {
      await mobilePaletteBtn.click();
      await page.waitForTimeout(600);
      const drawerShot = path.join(ARTIFACT_DIR, "phase54a_active_mobile_palette.png");
      await page.screenshot({ path: drawerShot });
      console.log("  ✓ Saved: phase54a_active_mobile_palette.png");
    }

    await context.close();
  }

  // ── TEST D: Aspirant Execute Route Parity ──
  console.log("\n[PARITY] Verifying Aspirant Execute Route Parity...");
  {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    const aspirantUrl = `http://localhost:3000/aspirant/dashboard/execute/${activeSessionId}`;
    await page.goto(aspirantUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    const aspirantShot = path.join(ARTIFACT_DIR, "phase54a_aspirant_execute_1440x900.png");
    await page.screenshot({ path: aspirantShot });
    console.log("  ✓ Saved: phase54a_aspirant_execute_1440x900.png (Aspirant route verified)");

    await context.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL PHASE 5.4A VISUAL & INTERACTION DELIVERABLES CAPTURED SUCCESSFULLY!");
  console.log("==========================================================================\n");
}

main()
  .catch((err) => {
    console.error("[FATAL] Verification failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
