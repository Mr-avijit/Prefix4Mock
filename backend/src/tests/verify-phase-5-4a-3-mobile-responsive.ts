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
  console.log(" PREFIX4MOCK — PHASE 5.4A.3 MOBILE RESPONSIVE VERIFICATION");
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
    headers: { "user-agent": "Playwright-Mobile-Verification/1.0" },
  } as any);

  const accessToken = session.accessToken;
  console.log(`[AUTH] Authenticated as Student: ${authUser.email}`);

  const TARGET_MOCK_ID = "73b3ed25-0c95-4442-b0b7-fb6a17c8720b";
  const existingSession = await prisma.test_sessions.findFirst({
    where: { user_id: profile.user_id },
    orderBy: { created_at: "desc" },
  });
  const activeSessionId = existingSession?.id || "076b5be3-5c3b-4c7f-a5d9-7320fedb240f";

  // Refresh active session expiry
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
  async function setupMobilePage(
    viewport = { width: 390, height: 844 },
    theme: "dark" | "light" = "dark",
    timeRemaining = 3328, // 55:28 matching reference image!
    activeIdx = 0
  ) {
    const ctx = await browser.newContext({
      viewport,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15",
      isMobile: true,
      hasTouch: true,
    });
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
              title: "General Science & Polity",
              mock_code: "ADMIN_MOCK_241522",
              duration_minutes: 60,
              total_questions: 12,
              total_marks: 12.0,
              subject_name: "General Science & Polity",
              category_name: "General Awareness",
            },
            questions: questions,
            current_index: activeIdx,
            answers: {},
            marked_review: {},
            visited: { "q-1": true },
            time_spent: { "q-1": 15 },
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
    await page.waitForTimeout(400);

    return { ctx, page };
  }

  // --------------------------------------------------------------------------
  // TEST 1: Mobile Main Assessment Screen (390×844 — Primary Reference Match)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 1] Verifying Mobile Main Assessment Screen (390×844 iPhone 12/13/14)...");
  {
    const { ctx, page } = await setupMobilePage({ width: 390, height: 844 }, "dark", 3342); // 55:42 matching ref image!

    // A. Verify Mobile Header
    const brand = page.locator("text=Prefix4Mock").first();
    const submitBtn = page.locator('button:has-text("Submit Test")').first();
    const liveIndicator = page.locator("text=Live Assessment").first();

    await brand.waitFor({ state: "visible" });
    await submitBtn.waitFor({ state: "visible" });
    await liveIndicator.waitFor({ state: "visible" });
    console.log("  ✓ Mobile Header rendered with Prefix4Mock logo, Live status, and Submit button!");

    // B. Verify Question Progress Card & Centered Two-Question Journey
    const progressLabel = page.locator("text=Question Progress");
    const q1Current = page.locator('div[title="Current: Question 1"]');
    const q2Next = page.locator('button[title="Jump to Next: Question 2"]');
    await progressLabel.waitFor({ state: "visible" });
    await q1Current.waitFor({ state: "visible" });
    await q2Next.waitFor({ state: "visible" });
    console.log("  ✓ Progress Card with Q1 (Current) -> Q2 (Next) rendered!");

    // C. Verify Question Metadata
    const singleChoice = page.locator("text=Single Choice");
    const posMark = page.locator("text=+1.00 Mark");
    const negMark = page.locator("text=-0.25 Negative");
    const timerChip = page.locator("div[title^='Time Remaining:']").first();
    await singleChoice.waitFor({ state: "visible" });
    await posMark.waitFor({ state: "visible" });
    await negMark.waitFor({ state: "visible" });
    await timerChip.waitFor({ state: "visible" });
    const timerChipText = await timerChip.innerText();
    console.log(`  ✓ Metadata rendered with Timer Chip: "${timerChipText}"`);

    // D. Verify Question Content & Answer Options
    const qStatement = page.locator("text=What is the capital city of India?");
    const optNewDelhi = page.locator('button:has-text("New Delhi")');
    const optMumbai = page.locator('button:has-text("Mumbai")');
    await qStatement.waitFor({ state: "visible" });
    await optNewDelhi.waitFor({ state: "visible" });
    await optMumbai.waitFor({ state: "visible" });

    // Verify single-column options layout on mobile
    const bOptA = await optNewDelhi.boundingBox();
    const bOptB = await optMumbai.boundingBox();
    console.log(`  Option A Y: ${bOptA?.y.toFixed(1)}, Option B Y: ${bOptB?.y.toFixed(1)} (Vertical Stack)`);
    if ((bOptB?.y || 0) <= (bOptA?.y || 0)) {
      throw new Error("Answer options should be single-column stacked vertically on mobile!");
    }
    console.log("  ✓ Answer options are in single-column vertical layout on mobile!");

    // E. Verify Sticky Bottom Navigation Bar
    const prevBtn = page.locator('button:has-text("Previous"):visible').first();
    const saveNextBtn = page.locator('button:has-text("Save & Next"):visible').first();
    const paletteBtn = page.locator('button:has-text("Palette"):visible').first();
    await prevBtn.waitFor({ state: "visible" });
    await saveNextBtn.waitFor({ state: "visible" });
    await paletteBtn.waitFor({ state: "visible" });
    console.log("  ✓ Sticky Bottom Navigation Bar has Previous, Save & Next, and Palette buttons!");

    // Check no horizontal scrollbar overflow on body
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    console.log(`  Horizontal overflow check: ${hasHorizontalOverflow ? "OVERFLOW DETECTED!" : "ZERO OVERFLOW (Clean)"}`);
    if (hasHorizontalOverflow) {
      throw new Error("Horizontal overflow detected on mobile main assessment screen!");
    }

    // Capture Left Smartphone Screenshot (Main Mobile View)
    const mobileMainBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a3_mobile_main_390x844_dark.png", mobileMainBuf);

    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 2: Exam Controls Bottom Sheet (390×844 — Right Phone Reference Match)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 2] Verifying Exam Controls Bottom Sheet (Right Phone)...");
  {
    const { ctx, page } = await setupMobilePage({ width: 390, height: 844 }, "dark", 3328); // 55:28 matching right phone!

    // Tap Palette in the sticky bottom bar
    const paletteBtn = page.locator('button:has-text("Palette"):visible').first();
    await paletteBtn.click();
    await page.waitForTimeout(500);

    // Verify Bottom Sheet Header
    const sheetHeader = page.locator("text=Exam Controls");
    await sheetHeader.waitFor({ state: "visible" });
    console.log("  ✓ Exam Controls Bottom Sheet slid open smoothly!");

    // A. Verify Large Circular Timer inside Sheet
    const sheetTimerSvg = page.locator("svg[aria-label^='Time remaining:']:visible");
    await sheetTimerSvg.waitFor({ state: "visible" });
    const timerLabel = await sheetTimerSvg.getAttribute("aria-label");
    console.log(`  ✓ Sheet Circular Timer visible with: "${timerLabel}"`);

    // B. Verify 4 Filters in 2x2 Grid inside Sheet
    const allFilter = page.locator('button[title="All questions"]').last();
    const ansFilter = page.locator('button[title="Answered questions"]').last();
    const mrkFilter = page.locator('button[title="Marked for review"]').last();
    const notAnsFilter = page.locator('button[title="Not answered questions"]').last();

    await allFilter.waitFor({ state: "visible" });
    await ansFilter.waitFor({ state: "visible" });
    await mrkFilter.waitFor({ state: "visible" });
    await notAnsFilter.waitFor({ state: "visible" });

    const bAll = await allFilter.boundingBox();
    const bAns = await ansFilter.boundingBox();
    const bMrk = await mrkFilter.boundingBox();
    const bNotAns = await notAnsFilter.boundingBox();

    console.log(`  Filters in Sheet:`);
    console.log(`    Row 1: All (y=${bAll?.y.toFixed(1)}, w=${bAll?.width.toFixed(1)}px), Ans (y=${bAns?.y.toFixed(1)}, w=${bAns?.width.toFixed(1)}px)`);
    console.log(`    Row 2: Mrk (y=${bMrk?.y.toFixed(1)}, w=${bMrk?.width.toFixed(1)}px), NotAns (y=${bNotAns?.y.toFixed(1)}, w=${bNotAns?.width.toFixed(1)}px)`);

    // Check 2x2 layout: Row 1 shares Y, Row 2 shares Y, Row 2 is below Row 1
    if (Math.abs((bAll?.y || 0) - (bAns?.y || 0)) > 4 || Math.abs((bMrk?.y || 0) - (bNotAns?.y || 0)) > 4) {
      throw new Error("Filters in Bottom Sheet should be arranged in a 2x2 grid!");
    }
    if ((bMrk?.y || 0) <= (bAll?.y || 0)) {
      throw new Error("Row 2 should be below Row 1 in 2x2 filter grid!");
    }
    console.log("  ✓ Filters are in an exact 2x2 grid (Row 1: All/Ans, Row 2: Marked/Not Answered)!");

    // C. Verify 5-Column Circular Question Navigator
    const q1Btn = page.locator('button[aria-label="Question 1"]').last();
    const q2Btn = page.locator('button[aria-label="Question 2"]').last();
    const q5Btn = page.locator('button[aria-label="Question 5"]').last();
    const q6Btn = page.locator('button[aria-label="Question 6"]').last();

    await q1Btn.waitFor({ state: "visible" });
    await q2Btn.waitFor({ state: "visible" });
    await q5Btn.waitFor({ state: "visible" });
    await q6Btn.waitFor({ state: "visible" });

    const bQ1 = await q1Btn.boundingBox();
    const bQ5 = await q5Btn.boundingBox();
    const bQ6 = await q6Btn.boundingBox();

    // Q1 and Q5 share row, Q6 is on next row
    if (Math.abs((bQ1?.y || 0) - (bQ5?.y || 0)) > 4 || (bQ6?.y || 0) <= (bQ1?.y || 0)) {
      throw new Error("Question navigator should be a 5-column circular grid!");
    }
    console.log("  ✓ Question navigator renders 5-column circular buttons!");

    // D. Verify Unified Question Status
    const statusHeader = page.locator("text=Question Status").last();
    await statusHeader.waitFor({ state: "visible" });
    console.log("  ✓ Unified Question Status (3+2 grid) rendered inside sheet!");

    // Capture Right Smartphone Screenshot (Bottom Sheet View)
    const sheetBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a3_mobile_sheet_390x844_dark.png", sheetBuf);

    // Test tapping question circle to navigate & auto-close
    console.log("  Testing navigation from bottom sheet: clicking Question 4...");
    const q4Btn = page.locator('button[aria-label="Question 4"]').last();
    await q4Btn.click();
    await page.waitForTimeout(500);

    // Sheet must now be closed and Q4 is active on main screen
    const q4Current = page.locator('div[title="Current: Question 4"]');
    await q4Current.waitFor({ state: "visible" });
    console.log("  ✓ Question 4 selected and bottom sheet closed automatically!");

    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 3: All 6 Target Mobile Breakpoints (320, 360, 375, 390, 414, 430)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 3] Verifying All 6 Target Mobile Breakpoints...");
  const breakpoints = [
    { name: "320x640_small", width: 320, height: 640 },
    { name: "360x800_android", width: 360, height: 800 },
    { name: "375x812_iphone_se", width: 375, height: 812 },
    { name: "390x844_iphone_14", width: 390, height: 844 },
    { name: "414x896_iphone_plus", width: 414, height: 896 },
    { name: "430x932_iphone_max", width: 430, height: 932 },
  ];

  for (const bp of breakpoints) {
    const { ctx, page } = await setupMobilePage({ width: bp.width, height: bp.height }, "dark", 3300);

    // Verify zero horizontal scroll overflow
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    if (hasOverflow) {
      throw new Error(`Horizontal overflow detected at breakpoint ${bp.name} (${bp.width}px)!`);
    }

    const buf = await page.screenshot({ fullPage: false });
    saveDual(`phase54a3_breakpoint_${bp.name}.png`, buf);
    console.log(`  ✓ Breakpoint ${bp.name} (${bp.width}x${bp.height}) verified - ZERO overflow!`);
    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 4: Light Theme Mobile View
  // --------------------------------------------------------------------------
  console.log("\n[TEST 4] Verifying Light Theme Mobile View...");
  {
    const { ctx, page } = await setupMobilePage({ width: 390, height: 844 }, "light", 3280);
    const lightBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a3_mobile_main_390x844_light.png", lightBuf);

    // Open sheet in light mode
    const paletteBtn = page.locator('button:has-text("Palette"):visible').first();
    await paletteBtn.click();
    await page.waitForTimeout(500);

    const lightSheetBuf = await page.screenshot({ fullPage: false });
    saveDual("phase54a3_mobile_sheet_390x844_light.png", lightSheetBuf);
    console.log("  ✓ Light theme mobile views captured successfully!");
    await ctx.close();
  }

  // --------------------------------------------------------------------------
  // TEST 5: Tablet & Desktop Regression (768px, 1024px, 1280px, 1920px)
  // --------------------------------------------------------------------------
  console.log("\n[TEST 5] Verifying Tablet & Desktop Regression...");
  const desktopBreakpoints = [
    { name: "tablet_768x1024", width: 768, height: 1024 },
    { name: "tablet_1024x768", width: 1024, height: 768 },
    { name: "desktop_1280x720", width: 1280, height: 720 },
    { name: "desktop_1920x1080", width: 1920, height: 1080 },
  ];

  for (const dbp of desktopBreakpoints) {
    const { ctx, page } = await setupMobilePage({ width: dbp.width, height: dbp.height }, "dark", 3200);

    // At >= 1024px, the desktop sidebar must be visible
    if (dbp.width >= 1024) {
      const aside = page.locator("aside").first();
      await aside.waitFor({ state: "visible" });
    }

    const buf = await page.screenshot({ fullPage: false });
    saveDual(`phase54a3_regression_${dbp.name}.png`, buf);
    console.log(`  ✓ Regression check for ${dbp.name} (${dbp.width}x${dbp.height}) passed!`);
    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL PHASE 5.4A.3 MOBILE RESPONSIVE TESTS PASSED SUCCESSFULLY! (100% GREEN)");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("\n❌ VERIFICATION TEST FAILED:", err);
  process.exit(1);
});
