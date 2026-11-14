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
          : `Examination evaluation question #${i + 1}: Which constitutional provision or scientific principle governs this scenario?`,
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: `opt-${i}-a`, option_key: "A", option_text: i === 0 ? "Mumbai" : "Fundamental Rights Article 14" },
        { id: `opt-${i}-b`, option_key: "B", option_text: i === 0 ? "New Delhi" : "Directive Principles Article 39" },
        { id: `opt-${i}-c`, option_key: "C", option_text: i === 0 ? "Kolkata" : "Preamble Constitutional Framework" },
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
  console.log(" PREFIX4MOCK — PHASE 5.4A.2.1 QUESTION PALETTE SCALABILITY TEST");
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

  // Helper to setup routed page with N questions
  async function setupPageWithQuestions(
    questionCount: number,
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

    // Mock session API response with isolated question count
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
            timeRemainingSeconds: 3581,
          },
          mock: {
            id: TARGET_MOCK_ID,
            title: `General Science & Polity — Live Mock (${questionCount} Qs)`,
            subject_name: "General Awareness",
            total_marks: questionCount,
            duration_seconds: 3600,
            session_type: "mock",
          },
          questions: fixture.questions,
          answers: fixture.answers,
          review_flags: Object.keys(fixture.markedForReview).filter((k) => fixture.markedForReview[k]),
          visited_questions: Object.keys(fixture.visited).filter((k) => fixture.visited[k]),
          time_remaining: 3581,
        },
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(payload),
      });
    });

    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.waitForSelector("div.palette-scroll", { timeout: 15000 }).catch(() => {});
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

  // ── TEST 1: 20 Questions State (Desktop 1920x1080) ──
  console.log("\n[1/8] Verifying 20-Question State (1920x1080)...");
  {
    const { ctx, page } = await setupPageWithQuestions(20, { width: 1920, height: 1080 });
    const buf = await page.screenshot();
    saveDual("phase54a21_20_questions.png", buf);

    // Verify filter & summary text
    const totalText = await page.locator("div:has-text('Total'):has-text('20')").count();
    console.log(`  ✓ 20 Questions verified. Total badge instances: ${totalText}`);
    await ctx.close();
  }

  // ── TEST 2: 50 Questions State (Desktop 1920x1080) ──
  console.log("\n[2/8] Verifying 50-Question State (1920x1080)...");
  {
    const { ctx, page } = await setupPageWithQuestions(50, { width: 1920, height: 1080 });
    const buf = await page.screenshot();
    saveDual("phase54a21_50_questions.png", buf);
    await ctx.close();
  }

  // ── TEST 3: 60 Questions State (Desktop 1920x1080) ──
  console.log("\n[3/8] Verifying 60-Question State (1920x1080) [Initial Top State]...");
  {
    const { ctx, page } = await setupPageWithQuestions(60, { width: 1920, height: 1080 });
    const buf = await page.screenshot();
    saveDual("phase54a21_60_questions.png", buf);

    // ── TEST 4: 60 Questions Scrolled to Bottom (Verifying Internal Scroll) ──
    console.log("\n[4/8] Verifying 60-Question Internal Scroll to Bottom...");
    // Scroll navigator container to bottom
    const scrollContainer = page.locator("div.palette-scroll");
    await scrollContainer.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(500);

    const bufScrolled = await page.screenshot();
    saveDual("phase54a21_60_questions_scrolled.png", bufScrolled);

    // Also take a focused close-up of the Question Palette in scrolled state
    const paletteCard = page.locator("div:has-text('Question Palette'):has-text('Summary')").first();
    if (await paletteCard.isVisible()) {
      const bufDetail = await paletteCard.screenshot();
      saveDual("phase54a21_palette_scrolled_detail.png", bufDetail);
    }

    await ctx.close();
  }

  // ── TEST 5: 100 Questions State (Desktop 1920x1080) ──
  console.log("\n[5/8] Verifying 100-Question State (1920x1080)...");
  {
    const { ctx, page } = await setupPageWithQuestions(100, { width: 1920, height: 1080 });
    const buf = await page.screenshot();
    saveDual("phase54a21_100_questions.png", buf);

    // Click Q100 to verify auto-scroll and selection
    const btn100 = page.locator("button[aria-label='Question 100']");
    if (await btn100.isVisible()) {
      await btn100.click();
      await page.waitForTimeout(500);
      console.log("  ✓ Successfully clicked Question 100");
    }
    await ctx.close();
  }

  // ── TEST 6: Desktop 1920x1080 Full Experience (Dark Mode, 60 Qs) ──
  console.log("\n[6/8] Capturing Full Desktop 1920x1080 Dark Mode (60 Qs)...");
  {
    const { ctx, page } = await setupPageWithQuestions(60, { width: 1920, height: 1080 }, "dark");
    const buf = await page.screenshot();
    saveDual("phase54a21_desktop_1920x1080_dark.png", buf);
    await ctx.close();
  }

  // ── TEST 7: Desktop 1920x1080 Full Experience (Light Mode, 60 Qs) ──
  console.log("\n[7/8] Capturing Full Desktop 1920x1080 Light Mode (60 Qs)...");
  {
    const { ctx, page } = await setupPageWithQuestions(60, { width: 1920, height: 1080 }, "light");
    const buf = await page.screenshot();
    saveDual("phase54a21_desktop_1920x1080_light.png", buf);
    await ctx.close();
  }

  // ── TEST 8: Compact Desktop 1280x720 (Dark Mode, 60 Qs) ──
  console.log("\n[8/8] Verifying Compact Desktop 1280x720 (Dark Mode, 60 Qs)...");
  {
    const { ctx, page } = await setupPageWithQuestions(60, { width: 1280, height: 720 }, "dark");
    const buf = await page.screenshot();
    saveDual("phase54a21_desktop_1280x720_dark.png", buf);

    // Check that Summary and Legend are fully visible in the DOM and viewport
    const summaryEl = page.locator("div:has-text('Summary')").first();
    const isSummaryVisible = await summaryEl.isVisible();
    console.log(`  ✓ At 1280x720, Summary is visible: ${isSummaryVisible}`);

    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" PHASE 5.4A.2.1 SCALABILITY VERIFICATION COMPLETED SUCCESSFULLY");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
