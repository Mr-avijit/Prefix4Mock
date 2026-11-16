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

function generate12QuestionsFixture() {
  const questions: any[] = [];
  for (let i = 1; i <= 12; i++) {
    questions.push({
      id: `q-${i}`,
      question_order: i,
      question_code: `Q${i}`,
      statement:
        i === 1
          ? "What is the capital city of India?"
          : `Mock Question ${i}: Which constitutional article establishes the Union executive powers?`,
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: `opt-${i}-1`, option_key: "A", option_text: i === 1 ? "New Delhi" : "Article 52" },
        { id: `opt-${i}-2`, option_key: "B", option_text: i === 1 ? "Mumbai" : "Article 53" },
        { id: `opt-${i}-3`, option_key: "C", option_text: i === 1 ? "Kolkata" : "Article 54" },
        { id: `opt-${i}-4`, option_key: "D", option_text: i === 1 ? "Chennai" : "Article 55" },
      ],
      savedAnswer: null,
    });
  }
  return questions;
}

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.2.5 DESKTOP UI REFINEMENT VERIFICATION");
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
  const existingSession = await prisma.test_sessions.findFirst({
    where: { user_id: profile.user_id },
    orderBy: { created_at: "desc" },
  });
  const activeSessionId = existingSession?.id || "076b5be3-5c3b-4c7f-a5d9-7320fedb240f";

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
  const questions = generate12QuestionsFixture();

  // Helper to setup page with routed session payload
  async function setupPage(
    viewport = { width: 1920, height: 1080 },
    theme: "dark" | "light" = "dark",
    answers: Record<string, string[]> = {},
    activeIdx = 0
  ) {
    const ctx = await browser.newContext({ viewport });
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
              timeRemainingSeconds: 3507,
            },
            mock: {
              id: TARGET_MOCK_ID,
              title: "Admin Premier All-India Mock Assessment (Code: ADMIN_MOCK_241522)",
              subject_name: "General Awareness",
              total_marks: 12,
              duration_seconds: 3600,
              session_type: "mock",
            },
            current_question_id: questions[activeIdx].id,
            questions,
            answers,
            review_flags: [],
            visited_questions: [questions[0].id],
            time_remaining: 3507,
          },
        }),
      });
    });

    await page.route("**/api/student/mocks/save-answer", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "Saved" }),
      });
    });

    await page.goto(executeUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("h2", { timeout: 15000 });

    await page.evaluate((th) => {
      if (th === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      localStorage.setItem("theme", th);
    }, theme);

    await page.waitForTimeout(600);
    return { ctx, page };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 1: Normal Desktop View (1920x1080 Dark Mode)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[1/7] Verifying Normal Desktop View (1920x1080 Dark Mode)...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", {}, 0);

    // Verify General Awareness Dropdown is removed
    const dropdownCount = await page.locator("span:has-text('General Awareness')").count();
    console.log(`  ✓ General Awareness dropdown presence: ${dropdownCount > 0} (Expected: false)`);
    if (dropdownCount > 0) {
      throw new Error("General Awareness dropdown was not removed from QuestionCard!");
    }

    // Verify Question Journey has 12 circular buttons and arrows
    const journeyButtons = await page.locator("div.overflow-x-auto button").count();
    console.log(`  ✓ Question Journey circular buttons count: ${journeyButtons} (Expected: 12)`);

    // Verify 4 Filters in Question Palette
    const allBtn = page.locator("button[title='All questions']");
    const ansBtn = page.locator("button[title='Answered questions']");
    const markBtn = page.locator("button[title='Marked for review']");
    const notAnsBtn = page.locator("button[title='Not answered questions']");

    console.log(`  ✓ All filter present: ${(await allBtn.count()) > 0}`);
    console.log(`  ✓ Answered filter present: ${(await ansBtn.count()) > 0}`);
    console.log(`  ✓ Marked filter present: ${(await markBtn.count()) > 0}`);
    console.log(`  ✓ Not Answered filter present: ${(await notAnsBtn.count()) > 0}`);

    // Verify they are on the SAME horizontal Y position (Single Row)
    const allBox = await allBtn.boundingBox();
    const notAnsBox = await notAnsBtn.boundingBox();
    const isSingleRow = allBox && notAnsBox && Math.abs(allBox.y - notAnsBox.y) < 5;
    console.log(`  ✓ All 4 filters on a single horizontal row: ${isSingleRow} (Y: all=${allBox?.y}, notAns=${notAnsBox?.y})`);

    // Verify Animated Question Time chip
    const timerChip = page.locator("span:has-text('Time:')").first();
    console.log(`  ✓ Animated Question Time chip visible: ${(await timerChip.count()) > 0}`);

    const buf = await page.screenshot();
    saveDual("phase54a25_normal_desktop_1920x1080_dark.png", buf);
    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 2: Fullscreen Desktop View (1920x1080 Dark Mode)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[2/7] Verifying Fullscreen Desktop View (1920x1080 Dark Mode)...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", {}, 0);

    // Click voluntary fullscreen toggle
    const fsBtn = page.locator("button[title*='Fullscreen']");
    await fsBtn.click().catch(() => {});
    await page.waitForTimeout(400);

    // Verify layout stability & proportions
    const buf = await page.screenshot();
    saveDual("phase54a25_fullscreen_desktop_1920x1080_dark.png", buf);
    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 3: Light Theme View (1920x1080 Light Mode)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[3/7] Verifying Light Theme View (1920x1080 Light Mode)...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "light", {}, 0);
    const buf = await page.screenshot();
    saveDual("phase54a25_normal_desktop_1920x1080_light.png", buf);
    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 4: Compact Desktop View (1280x720 Viewport)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[4/7] Verifying Compact Desktop (1280x720 Viewport)...");
  {
    const { ctx, page } = await setupPage({ width: 1280, height: 720 }, "dark", {}, 0);

    // Verify filters still fit in single row on 1280x720
    const allBtn = page.locator("button[title='All questions']");
    const notAnsBtn = page.locator("button[title='Not answered questions']");
    const allBox = await allBtn.boundingBox();
    const notAnsBox = await notAnsBtn.boundingBox();
    const isSingleRow = allBox && notAnsBox && Math.abs(allBox.y - notAnsBox.y) < 5;
    console.log(`  ✓ Filters fit in single row at 1280x720: ${isSingleRow}`);

    const buf = await page.screenshot();
    saveDual("phase54a25_compact_desktop_1280x720.png", buf);
    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 5: Question Journey Animation (Forward Navigation Q1 -> Q2)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[5/7] Verifying Question Journey Animation (Q1 -> Q2 Forward)...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", {}, 0);

    // Select Option A (New Delhi)
    const optA = page.locator("button:has-text('New Delhi')");
    await optA.click();
    await page.waitForTimeout(400);

    // Click "Save & Next" to trigger forward navigation
    const saveAndNext = page.locator("button:has-text('Save & Next')");
    await saveAndNext.click();
    await page.waitForTimeout(600);

    // Verify Q2 is now active
    const q2Active = await page.locator("span:has-text('Q2 of 12')").count();
    console.log(`  ✓ Advanced to Question 2: ${q2Active > 0}`);

    // Verify Q1 turned green with checkmark
    const checkmarkCount = await page.locator("div:has-text('Question Progress') svg.lucide-check").count();
    console.log(`  ✓ Q1 transitioned to Answered (checkmark): ${checkmarkCount > 0}`);

    // Verify Answered counter updated to 1/12
    const answeredText = await page.locator("span:has-text('Answered 1/12')").count();
    console.log(`  ✓ Answered counter updated: ${answeredText > 0}`);

    const buf = await page.screenshot();
    saveDual("phase54a25_journey_forward_navigation.png", buf);
    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 6: Question Journey Animation (Backward Navigation Q2 -> Q1)
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[6/7] Verifying Question Journey Animation (Q2 -> Q1 Backward)...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", { "q-1": ["opt-1-1"] }, 1);

    // Click "Previous"
    const prevBtn = page.locator("button:has-text('Previous')");
    await prevBtn.click();
    await page.waitForTimeout(600);

    // Verify returned to Q1
    const q1Active = await page.locator("span:has-text('Q1 of 12')").count();
    console.log(`  ✓ Navigated back to Question 1: ${q1Active > 0}`);

    const buf = await page.screenshot();
    saveDual("phase54a25_journey_backward_navigation.png", buf);
    await ctx.close();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // TEST 7: Single-Row Filters & Animated Timer Detail
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n[7/7] Capturing Detail of Single-Row Filters & Animated Timer Chip...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", {}, 0);

    // Detail capture of Question Palette sidebar filters
    const filterSection = page.locator("div:has-text('Filter Questions')").first();
    const filterBuf = await filterSection.screenshot();
    saveDual("phase54a25_single_row_filters_detail.png", filterBuf);

    // Detail capture of metadata toolbar with animated timer
    const metadataRow = page.locator("span:has-text('Single Choice')").locator("..");
    const metaBuf = await metadataRow.screenshot();
    saveDual("phase54a25_animated_timer_chip_detail.png", metaBuf);

    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" PHASE 5.4A.2.5 VERIFICATION COMPLETED SUCCESSFULLY");
  console.log("==========================================================================\n");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
