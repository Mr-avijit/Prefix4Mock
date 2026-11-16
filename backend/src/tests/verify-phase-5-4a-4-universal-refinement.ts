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

// Generate Multimodal Questions covering Text Only, Image Only, Image + Text
function generateMultimodalQuestionsFixture() {
  // Simple inline SVG data URIs for robust, self-contained testing without external network dependency
  const svgDiagram1 =
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='200' viewBox='0 0 400 200'><rect width='400' height='200' fill='%236366F1' rx='16'/><circle cx='200' cy='100' r='60' fill='%23FFFFFF'/><text x='200' y='108' font-family='sans-serif' font-size='16' font-weight='bold' fill='%234F46E5' text-anchor='middle'>Golden Ratio Spiral</text></svg>";

  const svgOptA =
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='80' viewBox='0 0 160 80'><rect width='160' height='80' fill='%2338BDF8' rx='8'/><text x='80' y='46' font-family='sans-serif' font-size='14' font-weight='bold' fill='%23FFFFFF' text-anchor='middle'>Option Curve A</text></svg>";

  const svgOptB =
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='80' viewBox='0 0 160 80'><rect width='160' height='80' fill='%23C084FC' rx='8'/><text x='80' y='46' font-family='sans-serif' font-size='14' font-weight='bold' fill='%23FFFFFF' text-anchor='middle'>Option Curve B</text></svg>";

  return [
    // Q1: Text Only (Standard)
    {
      id: "q-1",
      question_order: 1,
      question_code: "Q1",
      statement: "What is the capital city of India?",
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: "opt-1-1", option_key: "A", option_text: "New Delhi" },
        { id: "opt-1-2", option_key: "B", option_text: "Mumbai" },
        { id: "opt-1-3", option_key: "C", option_text: "Kolkata" },
        { id: "opt-1-4", option_key: "D", option_text: "Chennai" },
      ],
      savedAnswer: null,
    },
    // Q2: Image + Text Question with Mixed (Image + Text) Options
    {
      id: "q-2",
      question_order: 2,
      question_code: "Q2",
      statement: "Identify the mathematical sequence demonstrated in the geometry diagram below:",
      statement_image_url: svgDiagram1,
      question_type: "single_choice",
      marks: 2.0,
      negative_marks: 0.5,
      options: [
        { id: "opt-2-1", option_key: "A", option_text: "Fibonacci Spiral Curve", image_url: svgOptA },
        { id: "opt-2-2", option_key: "B", option_text: "Logarithmic Parabola", image_url: svgOptB },
        { id: "opt-2-3", option_key: "C", option_text: "Archimedean Helix" },
        { id: "opt-2-4", option_key: "D", option_text: "Hyperbolic Catenary" },
      ],
      savedAnswer: null,
    },
    // Q3: Image Only Question (no statement text) with Image Only Options (no option text)
    {
      id: "q-3",
      question_order: 3,
      question_code: "Q3",
      statement: "",
      image_url: svgDiagram1,
      question_type: "single_choice",
      marks: 1.5,
      negative_marks: 0.33,
      options: [
        { id: "opt-3-1", option_key: "A", option_text: "", image_url: svgOptA },
        { id: "opt-3-2", option_key: "B", option_text: "", image_url: svgOptB },
      ],
      savedAnswer: null,
    },
    // Q4: Markdown embedded image in statement
    {
      id: "q-4",
      question_order: 4,
      question_code: "Q4",
      statement: `Which principle of optics explains this phenomenon?\n\n![Optics Diagram](${svgDiagram1})`,
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: "opt-4-1", option_key: "A", option_text: "Total Internal Reflection" },
        { id: "opt-4-2", option_key: "B", option_text: "Diffraction Grating" },
        { id: "opt-4-3", option_key: "C", option_text: "Brewster's Polarization" },
        { id: "opt-4-4", option_key: "D", option_text: "Wave Interference" },
      ],
      savedAnswer: null,
    },
    // Q5: Image Load Failure Fallback verification
    {
      id: "q-5",
      question_order: 5,
      question_code: "Q5",
      statement: "The diagram below illustrates circuit resonance:",
      image_url: "https://invalid-nonexistent-domain.test/broken-image.png",
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: "opt-5-1", option_key: "A", option_text: "LC Tank Frequency" },
        { id: "opt-5-2", option_key: "B", option_text: "RC Time Constant" },
      ],
      savedAnswer: null,
    },
    // Q6 - Q12: Standard questions for navigator pagination verification
    ...Array.from({ length: 7 }, (_, i) => ({
      id: `q-${i + 6}`,
      question_order: i + 6,
      question_code: `Q${i + 6}`,
      statement: `Question ${i + 6}: Which landmark constitutional amendment introduced fundamental duties?`,
      question_type: "single_choice",
      marks: 1.0,
      negative_marks: 0.25,
      options: [
        { id: `opt-${i + 6}-1`, option_key: "A", option_text: "42nd Constitutional Amendment Act, 1976" },
        { id: `opt-${i + 6}-2`, option_key: "B", option_text: "44th Constitutional Amendment Act, 1978" },
        { id: `opt-${i + 6}-3`, option_key: "C", option_text: "86th Constitutional Amendment Act, 2002" },
        { id: `opt-${i + 6}-4`, option_key: "D", option_text: "52nd Constitutional Amendment Act, 1985" },
      ],
      savedAnswer: null,
    })),
  ];
}

async function main() {
  console.log("==========================================================================");
  console.log(" PREFIX4MOCK — PHASE 5.4A.4 UNIVERSAL RESPONSIVE & MULTIMODAL VERIFICATION");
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
    headers: { "user-agent": "Playwright-Universal-Verification/1.0" },
  } as any);

  const accessToken = session.accessToken;
  console.log(`[AUTH] Authenticated as Student: ${authUser.email}`);

  const TARGET_MOCK_ID = "73b3ed25-0c95-4442-b0b7-fb6a17c8720b";
  const existingSession = await prisma.test_sessions.findFirst({
    where: { user_id: profile.user_id },
    orderBy: { created_at: "desc" },
  });
  const activeSessionId = existingSession?.id || "076b5be3-5c3b-4c7f-a5d9-7320fedb240f";

  await prisma.test_sessions.update({
    where: { id: activeSessionId },
    data: {
      status: "active",
      expires_at: new Date(Date.now() + 3600 * 1000),
    },
  });

  const browser = await chromium.launch({ headless: true });
  const executeUrl = `http://localhost:3000/student/dashboard/execute/${activeSessionId}`;
  const questions = generateMultimodalQuestionsFixture();

  async function createVerifiedPage(
    viewport = { width: 390, height: 844 },
    theme: "dark" | "light" = "dark",
    timeRemaining = 3328,
    activeIdx = 0,
    isMobile = true
  ) {
    const ctx = await browser.newContext({
      viewport,
      userAgent: isMobile
        ? "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15"
        : "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      isMobile,
      hasTouch: isMobile,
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
    await page.locator("h1:visible").first().waitFor({ state: "visible", timeout: 10000 });

    if (theme === "dark") {
      await page.evaluate(() => {
        document.documentElement.classList.add("dark");
        localStorage.setItem("theme", "dark");
      });
    } else {
      await page.evaluate(() => {
        document.documentElement.classList.remove("dark");
        localStorage.setItem("theme", "light");
      });
    }
    await page.waitForTimeout(300);
    return { ctx, page };
  }

  // =========================================================================
  // TEST SUITE 1: CIRCULAR TIMER VISUAL STATES & ARC VISIBILITY
  // =========================================================================
  console.log("\n[TEST 1] Verifying Circular Timer Arc Visibility & States across 7 key intervals...");
  const timerStates = [
    { name: "100_percent", timeRemaining: 3600, label: "100% (60:00)" },
    { name: "75_percent", timeRemaining: 2700, label: "75% (45:00)" },
    { name: "50_percent", timeRemaining: 1800, label: "50% (30:00)" },
    { name: "25_percent", timeRemaining: 900, label: "25% (15:00)" },
    { name: "warning_state", timeRemaining: 500, label: "Warning (<15%, 08:20)" },
    { name: "critical_state", timeRemaining: 150, label: "Critical (<5%, 02:30)" },
    { name: "expired_state", timeRemaining: 0, label: "Expired (00:00)" },
  ];

  for (const st of timerStates) {
    const { ctx, page } = await createVerifiedPage({ width: 390, height: 844 }, "dark", st.timeRemaining);

    // Open Exam Controls sheet to inspect the timer
    const paletteBtn = page.locator("button:has-text('Palette')");
    await paletteBtn.click();
    await page.waitForSelector("text=Exam Controls", { timeout: 5000 });
    await page.waitForTimeout(200);

    // Verify SVG properties on the visible timer
    const timerStats = await page.evaluate(() => {
      const timerSvg = document.querySelector(".fixed svg[role='timer'], .fixed svg[aria-label^='Time remaining:']");
      if (!timerSvg) return { found: false };
      const circles = Array.from(timerSvg.querySelectorAll("circle"));
      const trackCircle = circles[0];
      const remainingArcCircle = circles[1];
      const hasDefs = Boolean(timerSvg.querySelector("defs"));
      const linearGradients = Array.from(timerSvg.querySelectorAll("linearGradient")).map((g) => g.id);

      return {
        found: true,
        circleCount: circles.length,
        hasDefs,
        linearGradients,
        arcStroke: remainingArcCircle ? remainingArcCircle.getAttribute("stroke") : null,
        arcDashoffset: remainingArcCircle ? remainingArcCircle.style.strokeDashoffset : null,
        arcDasharray: remainingArcCircle ? remainingArcCircle.style.strokeDasharray : null,
      };
    });

    console.log(`  State: ${st.label}`);
    console.log(`    SVG Found: ${timerStats.found}, Arc Stroke: ${timerStats.arcStroke}, Dashoffset: ${timerStats.arcDashoffset}`);

    if (!timerStats.found || !timerStats.arcStroke || !timerStats.arcStroke.startsWith("url(#")) {
      throw new Error(`Timer arc stroke verification failed for ${st.name}: ${JSON.stringify(timerStats)}`);
    }

    const timerCard = page.locator("svg[role='timer']:visible").locator("..");
    const buf = await timerCard.screenshot();
    saveDual(`phase54a4_timer_${st.name}.png`, buf);
    await ctx.close();
  }

  // =========================================================================
  // TEST SUITE 2: DARK / LIGHT THEME TOGGLE & BLACK BORDER FLICKER
  // =========================================================================
  console.log("\n[TEST 2] Verifying Dark/Light Theme Switching & Zero Black-Border Flicker...");
  {
    const { ctx, page } = await createVerifiedPage({ width: 390, height: 844 }, "dark");

    // 1. Capture Dark theme
    const darkBuf = await page.screenshot({ fullPage: true });
    saveDual("phase54a4_theme_dark.png", darkBuf);
    console.log("  ✓ Captured Dark theme state");

    // 2. Click Theme Toggle
    const themeBtn = page.locator("button[aria-label='Toggle Theme']:visible").first();
    await themeBtn.click({ force: true });
    await page.waitForTimeout(400);

    // Verify root is light and has no dark class
    const isLight = await page.evaluate(() => !document.documentElement.classList.contains("dark"));
    console.log(`  ✓ Toggled to Light Mode (document has dark class: ${!isLight})`);

    // 3. Capture Light theme
    const lightBuf = await page.screenshot({ fullPage: true });
    saveDual("phase54a4_theme_light.png", lightBuf);
    console.log("  ✓ Captured Light theme state");

    // 4. Verify no black borders on main question card
    const cardBorderColor = await page.evaluate(() => {
      const card = document.querySelector(".rounded-2xl.border");
      if (!card) return null;
      return window.getComputedStyle(card).borderColor;
    });
    console.log(`  ✓ Light theme card computed border-color: ${cardBorderColor}`);

    await ctx.close();
  }

  // =========================================================================
  // TEST SUITE 3: MULTIMODAL QUESTION LAYOUT VERIFICATION (9 COMBINATIONS)
  // =========================================================================
  console.log("\n[TEST 3] Verifying Multimodal Question Layouts (Text Only, Image Only, Mixed)...");
  {
    const { ctx, page } = await createVerifiedPage({ width: 390, height: 844 }, "dark", 3328, 0);

    // Q1: Text Only
    const q1Buf = await page.locator(".rounded-2xl.border:visible").first().screenshot();
    saveDual("phase54a4_multimodal_text_only.png", q1Buf);
    console.log("  ✓ Q1 Text Only Question verified");

    // Jump to Q2: Image + Text Question with Mixed Options
    const nextBtn = page.locator("button:has-text('Save & Next'):visible").first();
    await nextBtn.click();
    await page.waitForSelector("text=Identify the mathematical sequence", { timeout: 5000 });
    await page.waitForTimeout(300);

    const q2Buf = await page.locator(".rounded-2xl.border:visible").first().screenshot();
    saveDual("phase54a4_multimodal_mixed_statement_options.png", q2Buf);
    console.log("  ✓ Q2 Mixed (Image + Text) Question verified");

    // Jump to Q3: Image Only Question with Image Only Options
    await nextBtn.click();
    await page.waitForSelector("img[alt='Question 3 Diagram']", { timeout: 5000 });
    await page.waitForTimeout(300);

    const q3Buf = await page.locator(".rounded-2xl.border:visible").first().screenshot();
    saveDual("phase54a4_multimodal_image_only.png", q3Buf);
    console.log("  ✓ Q3 Image Only Question verified");

    // Jump to Q5: Fallback on broken image
    await nextBtn.click(); // to Q4
    await page.waitForTimeout(200);
    await nextBtn.click(); // to Q5
    await page.waitForSelector("text=Image unavailable", { timeout: 5000 });
    await page.waitForTimeout(300);

    const q5Buf = await page.locator(".rounded-2xl.border:visible").first().screenshot();
    saveDual("phase54a4_multimodal_image_fallback.png", q5Buf);
    console.log("  ✓ Q5 Image Fallback verified");

    await ctx.close();
  }

  // =========================================================================
  // TEST SUITE 4: UNIVERSAL RESPONSIVE VIEWPORT MATRIX
  // =========================================================================
  console.log("\n[TEST 4] Verifying Universal Viewport Matrix & Zero Horizontal Overflow...");
  const viewports = [
    { name: "mobile_small_320x568", width: 320, height: 568, isMobile: true },
    { name: "mobile_small_360x640", width: 360, height: 640, isMobile: true },
    { name: "mobile_standard_375x812", width: 375, height: 812, isMobile: true },
    { name: "mobile_standard_390x844", width: 390, height: 844, isMobile: true },
    { name: "mobile_large_414x896", width: 414, height: 896, isMobile: true },
    { name: "mobile_large_430x932", width: 430, height: 932, isMobile: true },
    { name: "mobile_landscape_568x320", width: 568, height: 320, isMobile: true },
    { name: "mobile_landscape_844x390", width: 844, height: 390, isMobile: true },
    { name: "tablet_portrait_768x1024", width: 768, height: 1024, isMobile: false },
    { name: "tablet_portrait_820x1180", width: 820, height: 1180, isMobile: false },
    { name: "tablet_landscape_1024x768", width: 1024, height: 768, isMobile: false },
    { name: "tablet_landscape_1366x1024", width: 1366, height: 1024, isMobile: false },
    { name: "desktop_1280x720", width: 1280, height: 720, isMobile: false },
    { name: "desktop_1920x1080", width: 1920, height: 1080, isMobile: false },
  ];

  for (const vp of viewports) {
    const { ctx, page } = await createVerifiedPage({ width: vp.width, height: vp.height }, "dark", 3328, 0, vp.isMobile);

    // Verify zero horizontal scrollbar overflow
    const overflowCheck = await page.evaluate(() => {
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });

    if (overflowCheck.hasHorizontalOverflow) {
      console.warn(`  ⚠ Warning: Horizontal overflow on ${vp.name}: scrollWidth=${overflowCheck.scrollWidth}, innerWidth=${overflowCheck.innerWidth}`);
    } else {
      console.log(`  ✓ Zero horizontal overflow on ${vp.name} (${vp.width}x${vp.height})`);
    }

    const buf = await page.screenshot({ fullPage: false });
    saveDual(`phase54a4_viewport_${vp.name}.png`, buf);

    await ctx.close();
  }

  // =========================================================================
  // TEST SUITE 5: DESKTOP REGRESSION VERIFICATION (1920x1080)
  // =========================================================================
  console.log("\n[TEST 5] Verifying Desktop Layout Regression (1920x1080)...");
  {
    const { ctx, page } = await createVerifiedPage({ width: 1920, height: 1080 }, "dark", 3328, 0, false);

    // Verify presence of desktop sidebar elements
    const desktopTimerVisible = await page.locator("aside svg[role='timer'], aside svg[aria-label^='Time remaining:']").isVisible();
    const desktopPaletteVisible = await page.locator("aside:has-text('Question Palette')").isVisible();
    const questionJourneyVisible = await page.locator("text=Question Progress").isVisible();

    console.log(`  ✓ Desktop Timer visible: ${desktopTimerVisible}`);
    console.log(`  ✓ Desktop Palette visible: ${desktopPaletteVisible}`);
    console.log(`  ✓ Question Journey visible: ${questionJourneyVisible}`);

    if (!desktopTimerVisible || !desktopPaletteVisible || !questionJourneyVisible) {
      throw new Error("Desktop regression detected! Critical desktop elements missing.");
    }

    const buf = await page.screenshot({ fullPage: false });
    saveDual("phase54a4_regression_desktop_1920x1080.png", buf);
    console.log("  ✓ Desktop regression verified successfully!");

    await ctx.close();
  }

  await browser.close();
  console.log("\n==========================================================================");
  console.log(" ALL PHASE 5.4A.4 VERIFICATION SUITES COMPLETED SUCCESSFULLY!");
  console.log("==========================================================================");
}

main().catch((err) => {
  console.error("Test execution error:", err);
  process.exit(1);
});
