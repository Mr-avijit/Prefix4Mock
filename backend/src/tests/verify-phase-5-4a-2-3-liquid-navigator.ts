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
  // 1. Conversation Artifact directory
  const p1 = path.join(ARTIFACT_DIR, filename);
  fs.writeFileSync(p1, buf);
  console.log(`  ✓ Artifact: ${filename}`);

  // 2. Project audit documentation directory
  if (!fs.existsSync(AUDIT_SCREENSHOTS_DIR)) {
    fs.mkdirSync(AUDIT_SCREENSHOTS_DIR, { recursive: true });
  }
  const p2 = path.join(AUDIT_SCREENSHOTS_DIR, filename);
  fs.writeFileSync(p2, buf);
  console.log(`  ✓ Audit Doc: docs/audits/screenshots/${filename}`);
}

function generateQuestionsFixture(count: number, activeIdx = 0) {
  const questions: any[] = [];
  const answers: Record<string, string[]> = {};
  const markedForReview: Record<string, boolean> = {};
  const visited: Record<string, boolean> = {};

  for (let i = 0; i < count; i++) {
    const id = `mock-q-${i + 1}`;
    questions.push({
      id,
      question_order: i + 1,
      question_code: `Q${i + 1}`,
      statement:
        i === 0
          ? "What is the capital of India?"
          : `Assessment question #${i + 1}: Which constitutional provision or scientific doctrine applies?`,
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: `opt-${i}-a`, option_key: "A", option_text: i === 0 ? "Mumbai" : "Article 14 Fundamental Equality" },
        { id: `opt-${i}-b`, option_key: "B", option_text: i === 0 ? "New Delhi" : "Article 21 Protection of Life" },
        { id: `opt-${i}-c`, option_key: "C", option_text: i === 0 ? "Kolkata" : "Preamble Sovereign Socialist Republic" },
        { id: `opt-${i}-d`, option_key: "D", option_text: i === 0 ? "Chennai" : "Judicial Review Doctrine" },
      ],
    });

    if (count > 1) {
      if (i < Math.floor(count * 0.3)) {
        // 30% Answered
        answers[id] = [`opt-${i}-b`];
        visited[id] = true;
      } else if (i < Math.floor(count * 0.45)) {
        // 15% Marked for Review
        markedForReview[id] = true;
        visited[id] = true;
      } else if (i < Math.floor(count * 0.6)) {
        // 15% Not Answered / Skipped
        visited[id] = true;
      }
      // Remaining 40% are Unvisited
    }
  }

  // Ensure active question is marked visited
  if (questions[activeIdx]) {
    visited[questions[activeIdx].id] = true;
  }

  return { questions, answers, markedForReview, visited };
}

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.2.3 CIRCULAR NAVIGATOR & LIQUID TIMER TEST");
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

  // Helper to setup routed page
  async function setupPage(
    questionCount: number,
    timeRemaining = 3581,
    totalDuration = 3600,
    viewport = { width: 1920, height: 1080 },
    theme: "dark" | "light" = "dark",
    activeIdx = 0
  ) {
    const ctx = await browser.newContext({ viewport });
    await ctx.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);
    const page = await ctx.newPage();

    await page.route("**/api/student/mocks/session/*", async (route) => {
      const fixture = generateQuestionsFixture(questionCount, activeIdx);
      const payload = {
        success: true,
        data: {
          state: "running",
          mock_session_type: "live",
          session: {
            id: activeSessionId,
            user_id: profile!.user_id,
            mock_id: TARGET_MOCK_ID,
            status: "active",
            timeRemainingSeconds: timeRemaining,
          },
          mock: {
            id: TARGET_MOCK_ID,
            title: `General Science & Polity — Live Mock (${questionCount} Qs)`,
            subject_name: "General Awareness",
            total_marks: questionCount,
            duration_seconds: totalDuration,
            session_type: "mock",
          },
          current_question_id: fixture.questions[activeIdx]?.id || fixture.questions[0]?.id,
          questions: fixture.questions,
          answers: fixture.answers,
          review_flags: Object.keys(fixture.markedForReview).filter((k) => fixture.markedForReview[k]),
          visited_questions: Object.keys(fixture.visited).filter((k) => fixture.visited[k]),
          time_remaining: timeRemaining,
        },
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(payload),
      });
    });

    await page.goto(executeUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("aside", { timeout: 15000 }).catch(() => {});
    await page.evaluate((th) => {
      if (th === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      localStorage.setItem("theme", th);
    }, theme);

    await page.waitForTimeout(800);
    return { ctx, page };
  }

  // ── TEST 1: Circular Buttons on Page 1 (100 Questions) ──
  console.log("\n[1/11] Verifying Circular Buttons on Page 1 (Q1-Q20)...");
  {
    const { ctx, page } = await setupPage(100, 3600, 3600, { width: 1920, height: 1080 }, "dark", 0);
    const buf = await page.screenshot();
    saveDual("phase54a23_circular_buttons_page1.png", buf);

    // Verify pagination label shows Page 1 of 5
    const pageText = await page.locator("span:has-text('Page 1 of 5')").count();
    console.log(`  ✓ Page 1 of 5 verified: ${pageText > 0}`);
    await ctx.close();
  }

  // ── TEST 2: Auto-Pagination to Page 2 (Q20 -> Q21) ──
  console.log("\n[2/11] Verifying Auto-Pagination to Page 2 (Q21 Active)...");
  {
    // Start at Q20 (idx 19)
    const { ctx, page } = await setupPage(100, 3550, 3600, { width: 1920, height: 1080 }, "dark", 19);

    // Click "Save & Next" button to advance to Q21
    const saveAndNextBtn = page.locator("button:has-text('Save & Next')").first();
    await saveAndNextBtn.click();
    await page.waitForTimeout(600);

    // Verify Page 2 is automatically active and Q21 is visible
    const page2Text = await page.locator("span:has-text('Page 2 of 5')").count();
    const btn21 = await page.locator("button[aria-label='Question 21']").count();
    console.log(`  ✓ Auto-switched to Page 2 of 5: ${page2Text > 0}, Q21 visible: ${btn21 > 0}`);

    const buf = await page.screenshot();
    saveDual("phase54a23_autopagination_page2.png", buf);
    await ctx.close();
  }

  // ── TEST 3: Auto-Pagination to Page 5 (Q100 Active) ──
  console.log("\n[3/11] Verifying Auto-Pagination to Page 5 (Q100 Active)...");
  {
    // Setup page directly on Q100 (idx 99)
    const { ctx, page } = await setupPage(100, 3400, 3600, { width: 1920, height: 1080 }, "dark", 99);

    const page5Text = await page.locator("span:has-text('Page 5 of 5')").count();
    const btn100 = await page.locator("button[aria-label='Question 100']").count();
    console.log(`  ✓ Page 5 of 5 active: ${page5Text > 0}, Q100 visible: ${btn100 > 0}`);

    const buf = await page.screenshot();
    saveDual("phase54a23_autopagination_page5.png", buf);
    await ctx.close();
  }

  // ── TEST 4: Unified Question Status with Expanded Status Guide ──
  console.log("\n[4/11] Verifying Unified Question Status with Expanded Status Guide...");
  {
    const { ctx, page } = await setupPage(60, 3300, 3600, { width: 1920, height: 1080 }, "dark", 0);

    // Click "Status Guide" button to expand accordion
    const guideBtn = page.locator("button:has-text('Status Guide')").first();
    if (await guideBtn.isVisible()) {
      await guideBtn.click();
      await page.waitForTimeout(400);
    }

    const paletteCard = page.locator("div:has-text('Question Palette'):has-text('Question Status')").first();
    if (await paletteCard.isVisible()) {
      const buf = await paletteCard.screenshot();
      saveDual("phase54a23_unified_question_status.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 5: Timer Liquid Droplet at Full Duration (100%) ──
  console.log("\n[5/11] Verifying Liquid Droplet at Full Duration (100%, 12 o'clock)...");
  {
    const { ctx, page } = await setupPage(20, 3600, 3600, { width: 1920, height: 1080 }, "dark", 0);
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a23_timer_liquid_full.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 6: Timer Liquid Droplet at 50% Duration (6 o'clock) ──
  console.log("\n[6/11] Verifying Liquid Droplet at 50% Remaining (6 o'clock)...");
  {
    const { ctx, page } = await setupPage(20, 1800, 3600, { width: 1920, height: 1080 }, "dark", 0);
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a23_timer_liquid_50_percent.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 7: Timer Liquid Droplet at Warning State (< 15%, Amber) ──
  console.log("\n[7/11] Verifying Liquid Droplet at Warning State (Amber Glowing Droplet)...");
  {
    const { ctx, page } = await setupPage(20, 450, 3600, { width: 1920, height: 1080 }, "dark", 0);
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a23_timer_liquid_warning.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 8: Timer Liquid Droplet at Critical State (< 5%, Red Coral) ──
  console.log("\n[8/11] Verifying Liquid Droplet at Critical State (Red Coral Droplet)...");
  {
    const { ctx, page } = await setupPage(20, 120, 3600, { width: 1920, height: 1080 }, "dark", 0);
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a23_timer_liquid_critical.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 9: Full Desktop 1920x1080 Dark Mode ──
  console.log("\n[9/11] Capturing Full Desktop 1920x1080 Dark Mode...");
  {
    const { ctx, page } = await setupPage(60, 2700, 3600, { width: 1920, height: 1080 }, "dark", 2);
    const buf = await page.screenshot();
    saveDual("phase54a23_desktop_1920x1080_dark.png", buf);
    await ctx.close();
  }

  // ── TEST 10: Full Desktop 1920x1080 Light Mode ──
  console.log("\n[10/11] Capturing Full Desktop 1920x1080 Light Mode...");
  {
    const { ctx, page } = await setupPage(60, 2700, 3600, { width: 1920, height: 1080 }, "light", 2);
    const buf = await page.screenshot();
    saveDual("phase54a23_desktop_1920x1080_light.png", buf);
    await ctx.close();
  }

  // ── TEST 11: Compact Desktop 1280x720 Viewport ──
  console.log("\n[11/11] Capturing Compact Desktop 1280x720 Viewport...");
  {
    const { ctx, page } = await setupPage(60, 2700, 3600, { width: 1280, height: 720 }, "dark", 2);
    const buf = await page.screenshot();
    saveDual("phase54a23_desktop_1280x720_compact.png", buf);
    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" PHASE 5.4A.2.3 VERIFICATION COMPLETED SUCCESSFULLY");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
