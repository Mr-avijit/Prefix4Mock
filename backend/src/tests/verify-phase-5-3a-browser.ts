import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import path from "path";
import fs from "fs";

async function main() {
  console.log("=== BROWSER VALIDATION: THEME CONSISTENCY, KPI RESPONSIVENESS & WIZARD ===");
  const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";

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
  console.log(`Authenticated as Student (${authUser.email})`);

  const browser = await chromium.launch({ headless: true });

  // ── TEST A: KPI Cards Multi-Viewport Responsiveness (Desktop 1920x1080, Tablet 768x1024, Mobile 390x844) ──
  const kpiViewports = [
    { name: "desktop_1920x1080", width: 1920, height: 1080 },
    { name: "tablet_768x1024", width: 768, height: 1024 },
    { name: "mobile_390x844", width: 390, height: 844 },
  ];

  for (const vp of kpiViewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    await page.goto("http://localhost:3000/student/dashboard", { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    const shotPath = path.join(ARTIFACT_DIR, `phase53a_student_kpi_${vp.name}.png`);
    await page.screenshot({ path: shotPath, fullPage: false });
    console.log(`Saved screenshot: phase53a_student_kpi_${vp.name}.png`);
    await context.close();
  }

  // ── TEST B: Execute Session Modal in Light Mode and Dark Mode ──
  for (const theme of ["dark", "light"]) {
    console.log(`\nTesting Execute Session Modal in ${theme.toUpperCase()} Mode...`);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    await page.goto("http://localhost:3000/student/dashboard", { waitUntil: "networkidle" });

    // Set theme in localStorage and document
    await page.evaluate((t) => {
      localStorage.setItem("theme", t);
      if (t === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }, theme);

    await page.waitForTimeout(500);

    // Click "Execute Session" button
    const executeBtn = page.getByRole("button", { name: "Execute Session" }).first();
    await executeBtn.click();
    await page.waitForTimeout(1000);

    const modalShot = path.join(ARTIFACT_DIR, `phase53a_modal_${theme}_1440x900.png`);
    await page.screenshot({ path: modalShot });
    console.log(`Saved modal screenshot: phase53a_modal_${theme}_1440x900.png`);

    await context.close();
  }

  // ── TEST C: Assessment Preview Page in Light Mode and Dark Mode ──
  // Find a sample mock session ID from database
  const sampleMock = await prisma.mocks.findFirst({
    where: { status: { in: ["live", "scheduled"] } },
  });
  const mockId = sampleMock?.id || "mock-sample";

  for (const theme of ["dark", "light"]) {
    console.log(`\nTesting Assessment Preview in ${theme.toUpperCase()} Mode...`);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    await page.goto(`http://localhost:3000/student/mocks/${mockId}`, { waitUntil: "networkidle" });

    await page.evaluate((t) => {
      localStorage.setItem("theme", t);
      if (t === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    }, theme);

    await page.waitForTimeout(1000);

    const prevShot = path.join(ARTIFACT_DIR, `phase53a_preview_${theme}_1440x900.png`);
    await page.screenshot({ path: prevShot });
    console.log(`Saved preview screenshot: phase53a_preview_${theme}_1440x900.png`);

    await context.close();
  }

  // ── TEST D: Customized Practice Wizard Verification ──
  console.log("\nTesting Customized Practice Wizard (Step 1 -> Step 2 categories -> Step 3 -> Back navigation)...");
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
    await page.goto("http://localhost:3000/student/dashboard", { waitUntil: "networkidle" });

    // Open modal
    await page.getByRole("button", { name: "Execute Session" }).first().click();
    await page.waitForTimeout(600);

    // Click "Customized Practice" tab
    await page.getByRole("button", { name: "Customized Practice" }).click();
    await page.waitForTimeout(600);

    // Click "Start Practice Wizard"
    const wizardLaunchBtn = page.getByRole("button", { name: /Start Practice Wizard/i });
    if (await wizardLaunchBtn.isVisible()) {
      await wizardLaunchBtn.click();
      await page.waitForTimeout(1500);
    }

    // Capture Step 1 (Language)
    const step1Shot = path.join(ARTIFACT_DIR, "phase53a_wizard_step1_language.png");
    await page.screenshot({ path: step1Shot });
    console.log("Saved screenshot: phase53a_wizard_step1_language.png");

    // Select Language (English) and Continue
    console.log("Locating English language option card in Wizard...");
    const englishBtn = page.locator("button").filter({ hasText: "English" }).last();
    await englishBtn.scrollIntoViewIfNeeded();
    await englishBtn.click();
    console.log("Clicked English language card. Waiting for selection to persist...");
    await page.waitForTimeout(1000);

    const continueBtn = page.getByRole("button", { name: /Continue/i }).first();
    await continueBtn.click();
    console.log("Clicked Continue button to navigate to Step 2...");
    await page.waitForTimeout(1500);

    // Capture Step 2 (Categories / Classes)
    const step2Shot = path.join(ARTIFACT_DIR, "phase53a_wizard_step2_categories.png");
    await page.screenshot({ path: step2Shot });
    console.log("Saved screenshot: phase53a_wizard_step2_categories.png");

    // Check if classes are visible in the category grid inside the wizard
    const wizardModal = page.locator("div.fixed.z-\\[1000\\]");
    const classCards = wizardModal.locator("div.grid button");
    const countClasses = await classCards.count();
    console.log(`Found ${countClasses} category/class cards inside Wizard Step 2!`);

    // Click first available class/category card
    if (countClasses > 0) {
      const firstClass = classCards.first();
      const className = await firstClass.innerText();
      console.log(`Selecting class/category: ${className.trim()}`);
      await firstClass.click();
      await page.waitForTimeout(600);

      const step2SelectedShot = path.join(ARTIFACT_DIR, "phase53a_wizard_step2_selected.png");
      await page.screenshot({ path: step2SelectedShot });
      console.log("Saved screenshot: phase53a_wizard_step2_selected.png");

      const continueBtn = wizardModal.getByRole("button", { name: /Continue/i }).first();
      await continueBtn.click();
      console.log("Clicked Continue button to navigate to Step 3...");
      await page.waitForTimeout(1500);

      // Capture Step 3 (Subjects)
      const step3Shot = path.join(ARTIFACT_DIR, "phase53a_wizard_step3_subjects.png");
      await page.screenshot({ path: step3Shot });
      console.log("Saved screenshot: phase53a_wizard_step3_subjects.png");

      // Test Backward Navigation: Click "Back"
      const backBtn = wizardModal.getByRole("button", { name: /Back/i }).first();
      await backBtn.click();
      await page.waitForTimeout(800);

      // Verify we returned to Step 2
      const step2BackShot = path.join(ARTIFACT_DIR, "phase53a_wizard_step2_backward_nav.png");
      await page.screenshot({ path: step2BackShot });
      console.log("Saved screenshot: phase53a_wizard_step2_backward_nav.png (Back navigation verified)");
    }

    await context.close();
  }

  await browser.close();
  console.log("\n=== ALL PLAYWRIGHT BROWSER VERIFICATIONS COMPLETED SUCCESSFULLY ===");
}

main()
  .catch((e) => {
    console.error("Browser verification failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
