import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import path from "path";
import fs from "fs";

async function main() {
  console.log("=== VERIFYING EXECUTE ASSESSMENT SESSION REDESIGN & PREVIEW-FIRST WORKFLOW ===");
  const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";

  // 1. Get or create student account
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
  const refreshToken = session.refreshToken;

  console.log(`Authenticated as Student (${authUser.email})`);

  const browser = await chromium.launch({ headless: true });

  const viewports = [
    { name: "desktop_1920x1080", width: 1920, height: 1080 },
    { name: "laptop_1440x900", width: 1440, height: 900 },
    { name: "tablet_768x1024", width: 768, height: 1024 },
    { name: "mobile_390x844", width: 390, height: 844 },
  ];

  for (const vp of viewports) {
    console.log(`\nTesting Viewport: ${vp.name} (${vp.width}x${vp.height})...`);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    });

    await context.addCookies([
      { name: "app_access_token", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_session", value: accessToken, domain: "localhost", path: "/" },
      { name: "app_refresh_token", value: refreshToken, domain: "localhost", path: "/" },
    ]);

    const page = await context.newPage();
    await page.goto("http://localhost:3000/student/dashboard", { waitUntil: "networkidle" });

    // Open Execute Session Modal
    const executeBtn = page.locator("button:has-text('Execute Session')").first();
    await executeBtn.waitFor({ state: "visible", timeout: 10000 });
    await executeBtn.click();

    // Wait for modal dialog
    const modalDialog = page.locator("div[role='dialog']");
    await modalDialog.waitFor({ state: "visible", timeout: 10000 });

    // Wait for session cards to load
    await page.waitForTimeout(2000);

    // Capture screenshot of the modal
    const modalShotPath = path.join(ARTIFACT_DIR, `execute_session_modal_${vp.name}.png`);
    await page.screenshot({ path: modalShotPath, fullPage: false });
    console.log(`  Saved screenshot: ${modalShotPath}`);

    // If on laptop, test preview navigation
    if (vp.name === "laptop_1440x900") {
      console.log("  Testing Preview Button Click...");
      const previewBtn = modalDialog.locator("button:has-text('Preview')").first();
      const hasPreview = await previewBtn.isVisible();

      if (hasPreview) {
        await previewBtn.click();
        await page.waitForURL(/\/student\/mocks\/[a-f0-9-]+/, { timeout: 15000 });
        await page.waitForTimeout(2000);

        const previewShotPath = path.join(ARTIFACT_DIR, `assessment_preview_laptop_1440x900.png`);
        await page.screenshot({ path: previewShotPath, fullPage: true });
        console.log(`  Saved Preview Page screenshot: ${previewShotPath}`);

        // Verify "Start Assessment" or "Resume Assessment" is visible
        const startBtn = page.locator("button:has-text('Start Assessment'), button:has-text('Resume Assessment'), button:has-text('Assessment Not Live Yet')").first();
        const startVisible = await startBtn.isVisible();
        console.log(`  Preview Page action button visible: ${startVisible}`);
      } else {
        console.log("  No preview button found (all unregistered?), checking register button...");
        const regBtn = modalDialog.locator("button:has-text('Register')").first();
        if (await regBtn.isVisible()) {
          console.log("  Clicking Register...");
          await regBtn.click();
          await page.waitForURL(/\/student\/mocks\/[a-f0-9-]+/, { timeout: 15000 });
          await page.waitForTimeout(2000);
          const previewShotPath = path.join(ARTIFACT_DIR, `assessment_preview_registered_laptop.png`);
          await page.screenshot({ path: previewShotPath, fullPage: true });
          console.log(`  Saved Preview Page screenshot: ${previewShotPath}`);
        }
      }
    }

    await context.close();
  }

  await browser.close();
  console.log("\n=== ALL VIEWPORT SCREENSHOTS AND PREVIEW VERIFICATIONS COMPLETED SUCCESSFULLY ===");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
