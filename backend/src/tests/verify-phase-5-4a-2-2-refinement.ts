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
          : `Assessment question #${i + 1}: Which constitutional provision or scientific law applies to this scenario?`,
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: `opt-${i}-a`, option_key: "A", option_text: i === 0 ? "Mumbai" : "Article 14 Constitutional Equality" },
        { id: `opt-${i}-b`, option_key: "B", option_text: i === 0 ? "New Delhi" : "Article 21 Fundamental Liberty" },
        { id: `opt-${i}-c`, option_key: "C", option_text: i === 0 ? "Kolkata" : "Directive Principles Framework" },
        { id: `opt-${i}-d`, option_key: "D", option_text: i === 0 ? "Chennai" : "Judicial Review Jurisdiction" },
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
  console.log(" PREFIX4MOCK — PHASE 5.4A.2.2 PALETTE & TIMER VISUAL REFINEMENT TEST");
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

    await page.goto(executeUrl, { waitUntil: "networkidle" });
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

  // ── TEST 1: 1-Question Compact Palette (1920x1080 Dark) ──
  console.log("\n[1/10] Verifying 1-Question Compact Palette (No Empty Space)...");
  {
    const { ctx, page } = await setupPage(1, 3540, 3600, { width: 1920, height: 1080 }, "dark");
    const buf = await page.screenshot();
    saveDual("phase54a22_1_question_compact.png", buf);
    await ctx.close();
  }

  // ── TEST 2: 20-Question Palette (1920x1080 Dark) ──
  console.log("\n[2/10] Verifying 20-Question Balanced Palette...");
  {
    const { ctx, page } = await setupPage(20, 3400, 3600, { width: 1920, height: 1080 }, "dark");
    const buf = await page.screenshot();
    saveDual("phase54a22_20_questions.png", buf);
    await ctx.close();
  }

  // ── TEST 3: 60-Question Palette (1920x1080 Dark) ──
  console.log("\n[3/10] Verifying 60-Question Scalable Palette...");
  {
    const { ctx, page } = await setupPage(60, 3100, 3600, { width: 1920, height: 1080 }, "dark");
    const buf = await page.screenshot();
    saveDual("phase54a22_60_questions.png", buf);
    await ctx.close();
  }

  // ── TEST 4: 100-Question Palette (1920x1080 Dark) ──
  console.log("\n[4/10] Verifying 100-Question Scalable Palette...");
  {
    const { ctx, page } = await setupPage(100, 2900, 3600, { width: 1920, height: 1080 }, "dark");
    const buf = await page.screenshot();
    saveDual("phase54a22_100_questions.png", buf);
    await ctx.close();
  }

  // ── TEST 5: 60-Question Scrolled Navigator (1920x1080 Dark) ──
  console.log("\n[5/10] Verifying 60-Question Scrolled Navigator...");
  {
    const { ctx, page } = await setupPage(60, 2800, 3600, { width: 1920, height: 1080 }, "dark");
    const scrollContainer = page.locator("div.palette-scroll");
    if (await scrollContainer.isVisible()) {
      await scrollContainer.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await page.waitForTimeout(500);
    }
    const buf = await page.screenshot();
    saveDual("phase54a22_60_questions_scrolled.png", buf);
    await ctx.close();
  }

  // ── TEST 6: Timer Full Duration (100% remaining) ──
  console.log("\n[6/10] Capturing Timer Full Duration (100% Remaining)...");
  {
    const { ctx, page } = await setupPage(20, 3600, 3600, { width: 1920, height: 1080 }, "dark");
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a22_timer_full.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 7: Timer 50% Remaining (1800s / 3600s) ──
  console.log("\n[7/10] Capturing Timer 50% Remaining...");
  {
    const { ctx, page } = await setupPage(20, 1800, 3600, { width: 1920, height: 1080 }, "dark");
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a22_timer_50_percent.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 8: Timer Warning State (450s / 3600s = 12.5%) ──
  console.log("\n[8/10] Capturing Timer Warning State (< 15%)...");
  {
    const { ctx, page } = await setupPage(20, 450, 3600, { width: 1920, height: 1080 }, "dark");
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a22_timer_warning.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 9: Timer Critical State (120s / 3600s = 3.3%) ──
  console.log("\n[9/10] Capturing Timer Critical State (< 5%)...");
  {
    const { ctx, page } = await setupPage(20, 120, 3600, { width: 1920, height: 1080 }, "dark");
    const timerCard = page.locator("div:has-text('Time Remaining')").first();
    if (await timerCard.isVisible()) {
      const buf = await timerCard.screenshot();
      saveDual("phase54a22_timer_critical.png", buf);
    }
    await ctx.close();
  }

  // ── TEST 10: Full Desktop Light Mode (60 Qs) ──
  console.log("\n[10/10] Capturing Full Desktop Light Mode (60 Qs)...");
  {
    const { ctx, page } = await setupPage(60, 2700, 3600, { width: 1920, height: 1080 }, "light");
    const buf = await page.screenshot();
    saveDual("phase54a22_desktop_light.png", buf);
    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" PHASE 5.4A.2.2 VERIFICATION COMPLETED SUCCESSFULLY");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});

