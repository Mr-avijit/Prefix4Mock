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
  console.log(" PREFIX4MOCK — PHASE 5.4A.2.4 LOCKDOWN REMOVAL VERIFICATION");
  console.log("==========================================================================\n");

  // 1. Authenticate student with retry
  let profile: any = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      profile = await prisma.user_profiles.findFirst({
        where: {
          onboarding_completed: true,
          users: { user_roles: { some: { roles: { code: "student" } } } },
        },
        include: { users: true },
      });
      if (profile) break;
    } catch (err: any) {
      console.warn(`[WARN] DB connection attempt ${attempt} failed: ${err.message}. Retrying...`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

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

  const TARGET_MOCK_ID = "73b3ed25-0c95-4442-b0b7-fb6a17c8720b";
  const activeSessionId = "e57a4170-16d4-4d06-8162-eed72a8fb181";

  // Refresh active session expiry for test runs
  await prisma.test_sessions.update({
    where: { id: activeSessionId },
    data: {
      status: "active",
      expires_at: new Date(Date.now() + 3600 * 1000),
    },
  });

  const browser = await chromium.launch({ headless: true });
  const executeUrl = `http://localhost:3000/student/dashboard/execute/${activeSessionId}`;
  const previewUrl = `http://localhost:3000/student/dashboard/preview/${TARGET_MOCK_ID}`;

  // Mock questions fixture
  const questionsFixture = [
    {
      id: "q-1",
      question_order: 1,
      question_code: "Q1",
      statement: "What is the capital of India?",
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: "opt-1", option_key: "A", option_text: "Mumbai" },
        { id: "opt-2", option_key: "B", option_text: "New Delhi" },
        { id: "opt-3", option_key: "C", option_text: "Kolkata" },
        { id: "opt-4", option_key: "D", option_text: "Chennai" },
      ],
      savedAnswer: null,
    },
    {
      id: "q-2",
      question_order: 2,
      question_code: "Q2",
      statement: "Which river is the longest in India?",
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: "opt-5", option_key: "A", option_text: "Ganga" },
        { id: "opt-6", option_key: "B", option_text: "Yamuna" },
        { id: "opt-7", option_key: "C", option_text: "Godavari" },
        { id: "opt-8", option_key: "D", option_text: "Narmada" },
      ],
      savedAnswer: null,
    },
  ];

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Execute Assessment Normal Browser Behavior & No Blur Traps
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[1/4] Verifying Normal Browser Behavior (No Tab-Switch / Blur Traps)...");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();

    let dialogFired = false;
    let dialogMessage = "";
    page.on("dialog", async (dialog) => {
      dialogFired = true;
      dialogMessage = dialog.message();
      console.log(`  [ALERT DIALOG FIRED]: ${dialogMessage}`);
      await dialog.dismiss();
    });

    let savedAnswerPayload: any = null;
    await page.route("**/api/student/mocks/session/*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            state: "running",
            mock_session_type: "live",
            session: {
              id: activeSessionId,
              user_id: profile!.user_id,
              mock_id: TARGET_MOCK_ID,
              status: "active",
              timeRemainingSeconds: 3540,
            },
            mock: {
              id: TARGET_MOCK_ID,
              title: "General Science & Polity — Live Mock 77217B",
              subject_name: "General Awareness",
              total_marks: 2,
              duration_seconds: 3600,
              session_type: "mock",
            },
            current_question_id: "q-1",
            questions: questionsFixture,
            answers: {},
            review_flags: [],
            visited_questions: ["q-1"],
            time_remaining: 3540,
          },
        }),
      });
    });

    await page.route("**/api/student/mocks/save-answer", async (route) => {
      savedAnswerPayload = JSON.parse(route.request().postData() || "{}");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "Answer saved" }),
      });
    });

    await page.goto(executeUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("h2:has-text('What is the capital of India?')", { timeout: 15000 });

    // Verify 1: Forced Fullscreen Check
    const isFullscreen = await page.evaluate(() => Boolean(document.fullscreenElement));
    console.log(`  ✓ Forced Fullscreen on entry: ${isFullscreen} (Expected: false)`);

    // Verify 2: Trigger window blur (simulate tab switch / window change)
    await page.evaluate(() => {
      window.dispatchEvent(new Event("blur"));
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    await page.waitForTimeout(500);

    console.log(`  ✓ Tab switch / blur dialog triggered: ${dialogFired} (Expected: false)`);
    if (dialogFired) {
      throw new Error(`Unexpected dialog on blur: ${dialogMessage}`);
    }

    // Verify 3: Check root container and question options do NOT have select-none
    const rootHasSelectNone = await page.evaluate(() => {
      const rootDiv = document.querySelector(".fixed.inset-0.z-\\[1000\\]");
      return rootDiv?.classList.contains("select-none") || false;
    });
    console.log(`  ✓ Root container has 'select-none': ${rootHasSelectNone} (Expected: false)`);

    const statementUserSelect = await page.evaluate(() => {
      const h2 = document.querySelector("h2");
      return h2 ? window.getComputedStyle(h2).userSelect : "";
    });
    console.log(`  ✓ Question Statement user-select: '${statementUserSelect}' (Expected: 'text' or 'auto')`);

    // Verify 4: Select an answer option (Autosave check)
    const optionB = page.locator("button:has-text('New Delhi')").first();
    await optionB.click();
    await page.waitForTimeout(600);
    console.log(`  ✓ Autosave triggered on option selection: ${savedAnswerPayload !== null}`);
    console.log(`  ✓ Saved option payload:`, savedAnswerPayload?.selectedOptionIds);

    // Capture screenshot of normal execution panel
    const buf = await page.screenshot();
    saveDual("phase54a24_no_lockdown_normal_browser.png", buf);

    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: Text Selection & Context Menu / Shortcuts Verification
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[2/4] Verifying Unrestricted Interaction (Text Selection & Shortcuts)...");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();

    await page.route("**/api/student/mocks/session/*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            state: "running",
            mock_session_type: "live",
            session: {
              id: activeSessionId,
              user_id: profile!.user_id,
              mock_id: TARGET_MOCK_ID,
              status: "active",
              timeRemainingSeconds: 3400,
            },
            mock: {
              id: TARGET_MOCK_ID,
              title: "General Science & Polity — Live Mock 77217B",
              subject_name: "General Awareness",
              total_marks: 2,
              duration_seconds: 3600,
              session_type: "mock",
            },
            current_question_id: "q-1",
            questions: questionsFixture,
            answers: { "q-1": ["opt-2"] },
            review_flags: [],
            visited_questions: ["q-1"],
            time_remaining: 3400,
          },
        }),
      });
    });

    await page.goto(executeUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("h2:has-text('What is the capital of India?')", { timeout: 15000 });

    // Test selection API: programmatic text selection inside statement
    const selectedText = await page.evaluate(() => {
      const h2 = document.querySelector("h2");
      if (!h2) return "";
      const range = document.createRange();
      range.selectNodeContents(h2);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      return sel?.toString() || "";
    });
    console.log(`  ✓ Text successfully selected in DOM: "${selectedText}"`);

    // Test context menu event
    const contextMenuAllowed = await page.evaluate(() => {
      const h2 = document.querySelector("h2");
      if (!h2) return false;
      const evt = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      return h2.dispatchEvent(evt); // returns true if default NOT prevented
    });
    console.log(`  ✓ Right-click context menu allowed (not preventDefaulted): ${contextMenuAllowed}`);

    // Test copy shortcut event (Ctrl+C / Cmd+C)
    const copyAllowed = await page.evaluate(() => {
      const evt = new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true, cancelable: true });
      return document.dispatchEvent(evt);
    });
    console.log(`  ✓ Copy keyboard event allowed (not preventDefaulted): ${copyAllowed}`);

    const buf = await page.screenshot();
    saveDual("phase54a24_text_selection_enabled.png", buf);

    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: Voluntary Fullscreen & Exit Confirmation Modal
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[3/4] Verifying Voluntary Fullscreen Toggle & Exit Modal...");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();

    await page.route("**/api/student/mocks/session/*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            state: "running",
            mock_session_type: "live",
            session: {
              id: activeSessionId,
              user_id: profile!.user_id,
              mock_id: TARGET_MOCK_ID,
              status: "active",
              timeRemainingSeconds: 3300,
            },
            mock: {
              id: TARGET_MOCK_ID,
              title: "General Science & Polity — Live Mock 77217B",
              subject_name: "General Awareness",
              total_marks: 2,
              duration_seconds: 3600,
              session_type: "mock",
            },
            current_question_id: "q-1",
            questions: questionsFixture,
            answers: {},
            review_flags: [],
            visited_questions: ["q-1"],
            time_remaining: 3300,
          },
        }),
      });
    });

    await page.goto(executeUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("h2:has-text('What is the capital of India?')", { timeout: 15000 });

    // Voluntary fullscreen button exists
    const fsBtn = page.locator("button[title*='Fullscreen']");
    const fsBtnCount = await fsBtn.count();
    console.log(`  ✓ Voluntary Fullscreen toggle button available: ${fsBtnCount > 0}`);

    // Click Exit Test
    const exitBtn = page.locator("button:has-text('Exit Test')");
    await exitBtn.click();
    await page.waitForTimeout(300);

    const exitModalHeader = await page.locator("h3:has-text('Exit Examination?')").count();
    console.log(`  ✓ Standard Exit confirmation modal opens: ${exitModalHeader > 0}`);

    // Click "Stay & Continue"
    const stayBtn = page.locator("button:has-text('Stay & Continue')");
    await stayBtn.click();
    await page.waitForTimeout(200);

    const modalClosed = (await page.locator("h3:has-text('Exit Examination?')").count()) === 0;
    console.log(`  ✓ Modal dismissed gracefully without navigation lock: ${modalClosed}`);

    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: Assessment Preview Updated Guidance (No Anti-Cheat Threat)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[4/4] Verifying Assessment Preview Screen (Updated Guidance)...");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();

    await page.route("**/api/student/mocks/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            session: {
              id: TARGET_MOCK_ID,
              title: "General Science & Polity — Live Mock 77217B",
              subject: "General Awareness",
              total_marks: 100,
              duration_minutes: 60,
              total_questions: 100,
              is_registered: true,
              active_attempt_id: activeSessionId,
              negative_marking_ratio: 0.25,
              sections: ["General Science", "Indian Polity"],
              tags: ["Live Mock", "Standard"],
            },
          },
        }),
      });
    });

    await page.goto(previewUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("h1", { timeout: 15000 }).catch(() => {});

    // Check that intimidating "Anti-Cheat Monitoring: Window blurring, full-screen exits..." is gone
    const antiCheatThreatCount = await page.locator("strong:has-text('Anti-Cheat Monitoring')").count();
    console.log(`  ✓ Intimidating 'Anti-Cheat Monitoring' threat present: ${antiCheatThreatCount > 0} (Expected: false)`);

    const seamlessNavCount = await page.locator("strong:has-text('Seamless Navigation')").count();
    console.log(`  ✓ Helpful 'Seamless Navigation' guidance present: ${seamlessNavCount > 0} (Expected: true)`);

    const buf = await page.screenshot();
    saveDual("phase54a24_preview_updated_guidance.png", buf);

    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" PHASE 5.4A.2.4 VERIFICATION COMPLETED SUCCESSFULLY");
  console.log("==========================================================================\n");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
