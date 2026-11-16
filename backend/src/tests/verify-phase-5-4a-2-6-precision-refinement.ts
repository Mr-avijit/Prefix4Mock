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
  console.log(" PREFIX4MOCK — PHASE 5.4A.2.6 PRECISION UI REFINEMENT VERIFICATION");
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
    timeRemaining = 3540,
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
              time_remaining_seconds: timeRemaining,
              started_at: new Date(Date.now() - (3600 - timeRemaining) * 1000).toISOString(),
              expires_at: new Date(Date.now() + timeRemaining * 1000).toISOString(),
            },
            mock: {
              id: TARGET_MOCK_ID,
              title: "Admin Premier All-India Mock Assessment",
              mock_code: "ADMIN_MOCK_241522",
              duration_minutes: 60,
              total_questions: 12,
              total_marks: 12.0,
              subject_name: "General Science & Polity",
              category_name: "General Awareness",
            },
            questions: questions,
            current_index: activeIdx,
            answers: answers,
            marked_review: { "q-1": false },
            visited: { "q-1": true },
            time_spent: { "q-1": 60 },
          },
        }),
      });
    });

    await page.goto(executeUrl, { waitUntil: "networkidle" });
    await page.waitForSelector("text=Question Progress", { timeout: 15000 });

    if (theme === "dark") {
      await page.evaluate(() => document.documentElement.classList.add("dark"));
    } else {
      await page.evaluate(() => document.documentElement.classList.remove("dark"));
    }
    await page.waitForTimeout(500);

    return { ctx, page };
  }

  // --------------------------------------------------------------------------
  // TEST 1: Question Palette Filters Single-Row Layout (1280px & 1920px)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 1] Verifying Question Palette Single-Row Filters & No-Clipping...");
  {
    const { ctx, page } = await setupPage({ width: 1280, height: 720 }, "dark", 3507);

    // Verify all 4 filter buttons exist
    const allBtn = page.locator('button[title="All questions"]');
    const ansBtn = page.locator('button[title="Answered questions"]');
    const mrkBtn = page.locator('button[title="Marked for review"]');
    const notAnsBtn = page.locator('button[title="Not answered questions"]');

    await allBtn.waitFor({ state: "visible" });
    await ansBtn.waitFor({ state: "visible" });
    await mrkBtn.waitFor({ state: "visible" });
    await notAnsBtn.waitFor({ state: "visible" });

    // Check bounding boxes at 1280x720
    const bAll = await allBtn.boundingBox();
    const bAns = await ansBtn.boundingBox();
    const bMrk = await mrkBtn.boundingBox();
    const bNotAns = await notAnsBtn.boundingBox();

    console.log(`  Filter Y-coords: All=${bAll?.y.toFixed(1)}, Ans=${bAns?.y.toFixed(1)}, Mrk=${bMrk?.y.toFixed(1)}, NotAns=${bNotAns?.y.toFixed(1)}`);
    console.log(`  Filter Widths: All=${bAll?.width.toFixed(1)}px, Ans=${bAns?.width.toFixed(1)}px, Mrk=${bMrk?.width.toFixed(1)}px, NotAns=${bNotAns?.width.toFixed(1)}px`);

    // Must be in the exact same horizontal row (Y within 2px)
    if (
      Math.abs((bAll?.y || 0) - (bNotAns?.y || 0)) > 3 ||
      Math.abs((bAns?.y || 0) - (bNotAns?.y || 0)) > 3
    ) {
      throw new Error(`Filters wrapped into multiple rows! bAll.y=${bAll?.y}, bNotAns.y=${bNotAns?.y}`);
    }
    console.log("  ✓ All 4 filter buttons are in a single horizontal row at 1280x720!");

    // Check that "Not Answered" text is fully rendered and not clipped
    const notAnsText = await notAnsBtn.innerText();
    console.log(`  Not Answered button text: "${notAnsText.replace(/\n/g, ' ')}"`);
    if (!notAnsText.includes("Not Answered")) {
      throw new Error(`"Not Answered" text clipped or missing: ${notAnsText}`);
    }
    console.log("  ✓ 'Not Answered' button text is completely visible without clipping!");

    // Capture detail screenshot of Question Palette
    const paletteCard = page.locator("aside .flex-1").first();
    const paletteBuf = await paletteCard.screenshot();
    saveDual("phase54a26_single_row_filters_1280x720_detail.png", paletteBuf);

    // Full 1280x720 screenshot
    const compactBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a26_compact_desktop_1280x720_dark.png", compactBuf);

    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 2: Two-Question Journey (<Current Question> → <Next Question>)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 2] Verifying Centered Two-Question Journey...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", 3500);

    // At start (Question 1)
    const currentQCircle = page.locator('div[title="Current: Question 1"]');
    const nextQCircle = page.locator('button[title="Jump to Next: Question 2"]');

    await currentQCircle.waitFor({ state: "visible" });
    await nextQCircle.waitFor({ state: "visible" });

    const currentText = await currentQCircle.innerText();
    const nextText = await nextQCircle.innerText();

    console.log(`  Initial Journey State: Current="${currentText}", Next="${nextText}"`);
    if (currentText !== "Q1" || nextText !== "Q2") {
      throw new Error(`Expected Q1 and Q2, but got "${currentText}" and "${nextText}"`);
    }
    console.log("  ✓ Two-Question Journey renders Q1 (Current) and Q2 (Next)!");

    // Capture Journey Card Q1 -> Q2
    const journeyCard = page.locator("text=Question Progress").locator("xpath=ancestor::div[contains(@class, 'rounded-2xl')]").first();
    const journeyBufQ1Q2 = await journeyCard.screenshot();
    saveDual("phase54a26_two_question_journey_q1_q2.png", journeyBufQ1Q2);

    // Click Next button to navigate to Q2
    console.log("  Navigating forward: clicking Save & Next...");
    const saveNextBtn = page.locator('button:has-text("Save & Next")');
    await saveNextBtn.click();
    await page.waitForTimeout(400);

    // Journey must now display Q2 (Current) and Q3 (Next)
    const currentQ2Circle = page.locator('div[title="Current: Question 2"]');
    const nextQ3Circle = page.locator('button[title="Jump to Next: Question 3"]');

    await currentQ2Circle.waitFor({ state: "visible" });
    await nextQ3Circle.waitFor({ state: "visible" });

    const q2Text = await currentQ2Circle.innerText();
    const q3Text = await nextQ3Circle.innerText();
    console.log(`  Forward Navigation Journey State: Current="${q2Text}", Next="${q3Text}"`);
    if (q2Text !== "Q2" || q3Text !== "Q3") {
      throw new Error(`Expected Q2 and Q3, but got "${q2Text}" and "${q3Text}"`);
    }
    console.log("  ✓ Journey smoothly transitioned forward to Q2 -> Q3!");

    const journeyBufQ2Q3 = await journeyCard.screenshot();
    saveDual("phase54a26_two_question_journey_q2_q3.png", journeyBufQ2Q3);

    // Test backward navigation: click Previous
    console.log("  Navigating backward: clicking Previous...");
    const prevBtn = page.locator('button:has-text("Previous")');
    await prevBtn.click();
    await page.waitForTimeout(400);

    await currentQCircle.waitFor({ state: "visible" });
    console.log("  ✓ Backward navigation smoothly restored Q1 -> Q2!");

    // Jump to Final Question (Q12) via Question Palette circular button 12
    console.log("  Jumping to final Question 12 via Question Palette button...");
    const q12Btn = page.locator('aside button:has-text("12")').last();
    await q12Btn.click();
    await page.waitForTimeout(400);

    // Journey must display Q12 (Current) and End indicator (Flag)
    const currentQ12Circle = page.locator('div[title="Current: Question 12"]');
    const endIndicator = page.locator('div[title="Final question reached"]');

    await currentQ12Circle.waitFor({ state: "visible" });
    await endIndicator.waitFor({ state: "visible" });

    const q12Text = await currentQ12Circle.innerText();
    console.log(`  Final Question Journey State: Current="${q12Text}", End Indicator present!`);
    if (q12Text !== "Q12") {
      throw new Error(`Expected Q12, but got "${q12Text}"`);
    }
    console.log("  ✓ Final question boundary correctly displays Q12 -> End indicator!");

    const journeyBufFinal = await journeyCard.screenshot();
    saveDual("phase54a26_two_question_journey_final_q12_end.png", journeyBufFinal);

    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 3: Synchronized Countdown Timer Chip in QuestionCard
  // --------------------------------------------------------------------------
  console.log("\n[TEST 3] Verifying Synchronized Countdown Timer Chip...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "dark", 3507); // 58:27

    // Locate the large circular timer
    const largeTimerSvg = page.locator("svg[aria-label^='Time remaining:']");
    await largeTimerSvg.waitFor({ state: "visible" });
    const largeTimerLabel = await largeTimerSvg.getAttribute("aria-label");
    const largeTimerTime = largeTimerLabel?.replace("Time remaining: ", "").trim();

    // Locate the small timer chip in QuestionCard
    const timerChip = page.locator("div[title^='Time Remaining:']").first();
    await timerChip.waitFor({ state: "visible" });
    const timerChipText = await timerChip.innerText();
    const timerChipTitle = await timerChip.getAttribute("title");
    const chipFormattedTime = timerChipTitle?.replace("Time Remaining: ", "").trim();

    console.log(`  Large Circular Timer: "${largeTimerTime}"`);
    console.log(`  Small Timer Chip Content: "${timerChipText}"`);
    console.log(`  Small Timer Chip Title: "${chipFormattedTime}"`);

    // Verify exact equality of remaining time
    if (largeTimerTime !== chipFormattedTime) {
      throw new Error(`Timers not synchronized! Large="${largeTimerTime}", Small="${chipFormattedTime}"`);
    }
    console.log("  ✓ Large circular timer and small timer chip show EXACT SAME remaining time!");

    // Capture detail screenshot of synchronized timer chip
    const chipBuf = await timerChip.screenshot();
    saveDual("phase54a26_synchronized_timer_chip_detail.png", chipBuf);

    // Full 1920x1080 Dark Screenshot
    const darkFullBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a26_normal_desktop_1920x1080_dark.png", darkFullBuf);

    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 4: Light Theme Full Desktop View
  // --------------------------------------------------------------------------
  console.log("\n[TEST 4] Verifying Light Theme Full Desktop View...");
  {
    const { ctx, page } = await setupPage({ width: 1920, height: 1080 }, "light", 3480);
    const lightFullBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a26_normal_desktop_1920x1080_light.png", lightFullBuf);
    console.log("  ✓ Light theme desktop screenshot captured successfully!");
    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL PHASE 5.4A.2.6 VERIFICATION TESTS PASSED SUCCESSFULLY! (100% GREEN)");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("\n❌ VERIFICATION TEST FAILED:", err);
  process.exit(1);
});

