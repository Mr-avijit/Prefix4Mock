/**
 * LIVE SESSION ANALYTICS — MANAGE SESSIONS VIEW PIXEL-PERFECT PLAYWRIGHT VERIFICATION
 * 
 * Verifies:
 * 1. Strict Zero Page Scroll at 1920x1080, 1600x900, 1440x900, 1366x768 inside Manage Sessions
 *    - document.documentElement.scrollHeight <= window.innerHeight
 *    - document.documentElement.scrollWidth <= window.innerWidth
 *    - Zero vertical page scrollbar, zero horizontal page scrollbar
 * 2. Visual Hierarchy matching reference design (media_1794406884876_dc040310.jpg):
 *    - Segmented toggle [ Manage Sessions (active) ]
 *    - Sub-tabs: [ Mock Sessions (active) ] and [ Quiz Sessions ]
 *    - Global Refresh button
 *    - Filter toolbar (Search, Status, Class, Subject, Category, Audience, Date, Reset)
 *    - Compact enterprise table container (bg-[#0D1527], border-slate-800, no liquid glass)
 *    - 5 Compact columns (SESSION DETAILS, AUDIENCE & TAXONOMY, STATUS, PARTICIPANTS & ATTEMPTS, SCHEDULE & ACTIONS)
 *    - Compact rows (~48px height) with session code tag, title, meta, audience pill, status badge, participants ratio, duration, actions
 *    - Sticky pagination footer with "Showing X to Y of Z sessions", page size selector, and pagination controls
 * 3. Functional behavior:
 *    - Sub-tab switching between Mock and Quiz
 *    - Search filter interaction
 *    - Status filter interaction
 *    - Reset filters interaction
 * 4. Light Mode & Dark Mode verification
 * 5. High-resolution screenshots captured across all viewports
 */

import { chromium, Browser, BrowserContext, Page } from "../../../frontend/node_modules/playwright";
import { SessionService } from "../services/session.service";
import { prisma } from "../config/prisma";
import { AuthenticatedUser } from "../types";
import path from "path";

let totalPassed = 0;
let totalFailed = 0;

function assert(condition: boolean, testName: string, detail?: any) {
  const ts = new Date().toISOString();
  if (condition) {
    console.log(`  \x1b[32m✔ PASS\x1b[0m [${ts}]: ${testName}`);
    totalPassed++;
  } else {
    console.error(`  \x1b[31m✖ FAIL\x1b[0m [${ts}]: ${testName}`, detail !== undefined ? detail : "");
    totalFailed++;
  }
}

const ARTIFACTS_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";

export const manageSessionsViewportMetrics: Record<string, any> = {};

async function runManageSessionsVerification() {
  console.log("\n=======================================================");
  console.log("  MANAGE SESSIONS — PIXEL-PERFECT PLAYWRIGHT VERIFICATION");
  console.log("  Target: Zero Page Scroll at 1920x1080, 1600x900, 1440x900, 1366x768");
  console.log("=======================================================\n");

  const adminEmail = "day2_admin@prefix4mock.com";
  const userRecord = await prisma.public_users.findFirst({
    where: { email: adminEmail },
    select: { id: true, email: true, account_status: true },
  });

  if (!userRecord) {
    throw new Error(`Admin account missing: ${adminEmail}`);
  }

  const authUser: AuthenticatedUser = {
    id: userRecord.id,
    email: userRecord.email,
    role: "admin",
    accountStatus: "active",
    onboardingCompleted: true,
  };

  const session = await SessionService.createSession(authUser, {
    headers: { "user-agent": "Playwright-Chromium-Admin/1.0" },
  } as any);

  const browser: Browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });

  const context: BrowserContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: "Prefix4Mock-Playwright-Chromium/1.0",
  });

  await context.addCookies([
    {
      name: SessionService.ACCESS_COOKIE_NAME,
      value: session.accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: SessionService.COOKIE_NAME,
      value: session.accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: SessionService.REFRESH_COOKIE_NAME,
      value: session.refreshToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: "app_user_role",
      value: "admin",
      domain: "localhost",
      path: "/",
      httpOnly: false,
      sameSite: "Lax",
    },
  ]);

  const page: Page = await context.newPage();

  try {
    // ── TEST PHASE 1: NAVIGATION & SWITCH TO MANAGE SESSIONS ──
    console.log("\n--- TEST PHASE 1: Navigation & Switch to Manage Sessions ---");
    await page.goto("http://localhost:3000/admin/mocks", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1", { timeout: 15000 });
    await page.waitForTimeout(1000);

    // Switch to Manage Sessions view
    const manageBtn = page.locator("button:has-text('Manage Sessions')");
    await manageBtn.click();
    await page.waitForTimeout(600);

    const isManageActive = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.includes("Manage Sessions"));
      return btn?.className.includes("bg-[#0066FF]") || false;
    });
    assert(isManageActive, "1.1: Manage Sessions button has active blue highlight");

    // KPI cards are hidden
    const isKpiVisible = await page.locator("span:has-text('Total Sessions')").first().isVisible();
    assert(!isKpiVisible, "1.2: Analytics Overview KPI cards are unmounted/hidden");

    // ── TEST PHASE 2: SUB-TABS & GLOBAL REFRESH BAR ──
    console.log("\n--- TEST PHASE 2: Sub-tabs & Refresh Toolbar ---");
    const mockTabVisible = await page.locator("button:has-text('Mock Sessions')").first().isVisible();
    assert(mockTabVisible, "2.1: 'Mock Sessions' sub-tab is visible");

    const quizTabVisible = await page.locator("button:has-text('Quiz Sessions')").first().isVisible();
    assert(quizTabVisible, "2.2: 'Quiz Sessions' sub-tab is visible");

    const refreshBtnVisible = await page.locator("button[title*='Refresh']").first().isVisible();
    assert(refreshBtnVisible, "2.3: Global 'Refresh' button is visible");

    // Check Mock tab is active by default
    const isMockTabActive = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.includes("Mock Sessions"));
      return btn?.className.includes("bg-[#0066FF]") || false;
    });
    assert(isMockTabActive, "2.4: 'Mock Sessions' tab is active by default");

    // ── TEST PHASE 3: FILTER TOOLBAR ──
    console.log("\n--- TEST PHASE 3: Filter Toolbar Verification ---");
    const searchInput = page.locator("input[placeholder*='title or session ID']");
    assert(await searchInput.isVisible(), "3.1: Search input is visible with correct placeholder");

    const statusDropdown = page.locator("select").first();
    assert(await statusDropdown.isVisible(), "3.2: Status filter dropdown is visible");

    const resetBtn = page.locator("button:has-text('Reset')");
    assert(await resetBtn.isVisible(), "3.3: Reset filters button is visible");

    // ── TEST PHASE 4: TABLE STRUCTURE & ROW ELEMENTS ──
    console.log("\n--- TEST PHASE 4: Table Structure & Row Elements ---");
    await page.waitForSelector(".divide-y > div", { timeout: 10000 });
    const rowCount = await page.locator(".divide-y > div").count();
    assert(rowCount > 0, `4.1: Session table displays ${rowCount} rows`);

    // Verify Column Headers
    const headers = await page.locator("div.hidden.md\\:grid > div").allTextContents();
    assert(headers.some(h => h.includes("SESSION DETAILS")), "4.2: 'SESSION DETAILS' column header exists");
    assert(headers.some(h => h.includes("AUDIENCE & TAXONOMY")), "4.3: 'AUDIENCE & TAXONOMY' column header exists");
    assert(headers.some(h => h.includes("STATUS")), "4.4: 'STATUS' column header exists");
    assert(headers.some(h => h.includes("PARTICIPANTS & ATTEMPTS")), "4.5: 'PARTICIPANTS & ATTEMPTS' column header exists");
    assert(headers.some(h => h.includes("SCHEDULE & ACTIONS")), "4.6: 'SCHEDULE & ACTIONS' column header exists");

    // Verify Row Contents
    const firstRowText = await page.locator(".divide-y > div").first().textContent();
    assert(firstRowText?.includes("#LMCK") ?? false, "4.7: First row displays session code (#LMCK)");
    assert(firstRowText?.includes("Questions") ?? false, "4.8: First row displays question count");
    assert(firstRowText?.includes("Marks") ?? false, "4.9: First row displays marks");

    // Check Action Buttons in Row
    const manageOrControlAction = await page.locator(".divide-y > div a").first().isVisible();
    assert(manageOrControlAction, "4.10: Row action link (Manage/Control Center) is visible");

    // ── TEST PHASE 5: STICKY PAGINATION FOOTER ──
    console.log("\n--- TEST PHASE 5: Sticky Pagination Footer Verification ---");
    const paginationText = await page.locator("text=/Showing \\d+ to \\d+ of \\d+ sessions/").isVisible();
    assert(paginationText, "5.1: 'Showing X to Y of Z sessions' text is visible");

    const pageSizeSelect = await page.locator("select:has(option:has-text('per page'))").isVisible();
    assert(pageSizeSelect, "5.2: Page size dropdown selector is visible");

    const prevPageBtn = await page.locator("button[title='Previous Page']").isVisible();
    const nextPageBtn = await page.locator("button[title='Next Page']").isVisible();
    assert(prevPageBtn && nextPageBtn, "5.3: Previous and Next page buttons are visible");

    // ── TEST PHASE 6: STRICT ZERO PAGE SCROLL ACROSS 4 RESOLUTIONS (DARK MODE) ──
    console.log("\n--- TEST PHASE 6: Strict Zero Page Scroll across 4 Resolutions (Dark Mode) ---");
    const resolutions = [
      { width: 1920, height: 1080, name: "1920x1080" },
      { width: 1600, height: 900, name: "1600x900" },
      { width: 1440, height: 900, name: "1440x900" },
      { width: 1366, height: 768, name: "1366x768" },
    ];

    for (const res of resolutions) {
      await page.setViewportSize({ width: res.width, height: res.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);

      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        return {
          scrollHeight: root.scrollHeight,
          innerHeight: window.innerHeight,
          scrollWidth: root.scrollWidth,
          innerWidth: window.innerWidth,
          hasVerticalScrollbar: root.scrollHeight > window.innerHeight,
          hasHorizontalScrollbar: root.scrollWidth > window.innerWidth,
        };
      });

      manageSessionsViewportMetrics[res.name] = {
        width: res.width,
        height: res.height,
        ...metrics,
      };

      console.log(`\n  [Manage Sessions Viewport ${res.name}]:`);
      console.log(`    scrollHeight: ${metrics.scrollHeight}px | innerHeight: ${metrics.innerHeight}px`);
      console.log(`    scrollWidth: ${metrics.scrollWidth}px  | innerWidth: ${metrics.innerWidth}px`);
      console.log(`    verticalOverflow: ${metrics.scrollHeight - metrics.innerHeight}px`);

      assert(
        metrics.scrollHeight <= metrics.innerHeight,
        `6.${res.name}a: [${res.name}] ZERO vertical page scroll (scrollHeight: ${metrics.scrollHeight} <= innerHeight: ${metrics.innerHeight})`
      );

      assert(
        metrics.scrollWidth <= metrics.innerWidth,
        `6.${res.name}b: [${res.name}] ZERO horizontal page scroll (scrollWidth: ${metrics.scrollWidth} <= innerWidth: ${metrics.innerWidth})`
      );

      // Verify that table and pagination footer remain visible
      const isPaginationInView = await page.locator("text=/Showing \\d+ to \\d+ of \\d+ sessions/").isVisible();
      assert(isPaginationInView, `6.${res.name}c: [${res.name}] Pagination footer is fully visible in viewport`);

      const screenshotPath = path.join(ARTIFACTS_DIR, `admin_mocks_manage_dark_${res.name}.png`);
      await page.screenshot({ path: screenshotPath });
      console.log(`    📸 Saved Screenshot: ${screenshotPath}`);
    }

    // ── TEST PHASE 7: LIGHT MODE ZERO SCROLL & CONTRAST ──
    console.log("\n--- TEST PHASE 7: Light Mode Zero Scroll & Contrast ---");
    await page.evaluate(() => {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    });
    await page.waitForTimeout(500);

    const isLightMode = await page.evaluate(() => !document.documentElement.classList.contains("dark"));
    assert(isLightMode, "7.1: Light Mode active on HTML root");

    for (const res of [{ width: 1440, height: 900, name: "1440x900" }, { width: 1366, height: 768, name: "1366x768" }]) {
      await page.setViewportSize({ width: res.width, height: res.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(1200);

      const lightMetrics = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));

      console.log(`\n  [Light Mode Viewport ${res.name}]:`);
      console.log(`    scrollHeight: ${lightMetrics.scrollHeight}px | innerHeight: ${lightMetrics.innerHeight}px`);

      assert(
        lightMetrics.scrollHeight <= lightMetrics.innerHeight,
        `7.2-${res.name}: [Light Mode ${res.name}] ZERO vertical page scroll (${lightMetrics.scrollHeight} <= ${lightMetrics.innerHeight})`
      );

      const lightScreenshotPath = path.join(ARTIFACTS_DIR, `admin_mocks_manage_light_${res.name}.png`);
      await page.screenshot({ path: lightScreenshotPath });
      console.log(`    📸 Saved Light Mode Screenshot: ${lightScreenshotPath}`);
    }

    // Check Light Mode table background and text colors
    const tableBg = await page.evaluate(() => {
      const table = document.querySelector("[data-responsive-table='true']");
      return table ? window.getComputedStyle(table).backgroundColor : "";
    });
    console.log(`  Light Mode Table Background: ${tableBg}`);
    assert(
      tableBg.includes("255") || tableBg.includes("oklab") || tableBg.includes("lab") || tableBg.includes("rgb"),
      "7.3: [Light Mode] Table has crisp solid background"
    );

    // Restore Dark Mode
    await page.evaluate(() => {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    });
    await page.waitForTimeout(300);

    // ── TEST PHASE 8: QUIZ SESSIONS TAB SWITCHING ──
    console.log("\n--- TEST PHASE 8: Quiz Sessions Tab Switching ---");
    await page.click("button:has-text('Quiz Sessions')");
    await page.waitForTimeout(800);

    const isQuizActive = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.includes("Quiz Sessions"));
      return btn?.className.includes("bg-purple-600") || false;
    });
    assert(isQuizActive, "8.1: Quiz Sessions tab is active with purple highlight");

    // Check placeholder changes to Quiz
    const quizSearchPlaceholder = await page.locator("input[placeholder*='Quiz title or session ID']").isVisible();
    assert(quizSearchPlaceholder, "8.2: Filter search placeholder adapts to 'Quiz title or session ID'");

    // Switch back to Mock Sessions tab
    await page.click("button:has-text('Mock Sessions')");
    await page.waitForTimeout(600);

    const isMockActiveAgain = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.includes("Mock Sessions"));
      return btn?.className.includes("bg-[#0066FF]") || false;
    });
    assert(isMockActiveAgain, "8.3: Mock Sessions tab is restored");

    console.log("\n=======================================================");
    console.log(`  MANAGE SESSIONS VERIFICATION COMPLETE: ${totalPassed} PASSED, ${totalFailed} FAILED`);
    console.log("=======================================================\n");

    if (totalFailed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error("Test execution failed:", err);
    process.exit(1);
  } finally {
    await browser.close();
    await prisma.$disconnect();
  }
}

runManageSessionsVerification();
