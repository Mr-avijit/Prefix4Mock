import { chromium } from "../../../frontend/node_modules/playwright";
import { prisma } from "../config/prisma";
import { SessionService } from "../services/session.service";
import { AuthenticatedUser } from "../types";
import path from "path";

async function main() {
  console.log("=== CAPTURING FULL PREVIEW PAGE AFTER COMPILATION ===");
  const ARTIFACT_DIR = "/Users/apple/.gemini/antigravity/brain/c1789ef0-2d34-4273-b258-6b67423849fd";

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

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
  });

  await context.addCookies([
    { name: "app_access_token", value: session.accessToken, domain: "localhost", path: "/" },
    { name: "app_session", value: session.accessToken, domain: "localhost", path: "/" },
    { name: "app_refresh_token", value: session.refreshToken, domain: "localhost", path: "/" },
  ]);

  const page = await context.newPage();
  
  // Directly navigate to the preview page for the first mock
  const firstMock = await prisma.mocks.findFirst({
    where: { status: "live" },
  });

  if (!firstMock) throw new Error("No live mock found");

  console.log(`Navigating to Preview Page for Mock: ${firstMock.title} (${firstMock.id})...`);
  await page.goto(`http://localhost:3000/student/mocks/${firstMock.id}`, { waitUntil: "networkidle" });

  // Wait for the Start Assessment button or Details to appear
  const actionBtn = page.locator("button:has-text('Start Assessment'), button:has-text('Register for Assessment'), button:has-text('Resume Assessment')").first();
  await actionBtn.waitFor({ state: "visible", timeout: 20000 });
  console.log("Preview Page successfully loaded! Action button is visible.");

  // Save screenshot
  const previewShotPath = path.join(ARTIFACT_DIR, `assessment_preview_laptop_1440x900.png`);
  await page.screenshot({ path: previewShotPath, fullPage: true });
  console.log(`Saved screenshot: ${previewShotPath}`);

  // Also capture mobile preview screenshot
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const mobileShotPath = path.join(ARTIFACT_DIR, `assessment_preview_mobile_390x844.png`);
  await page.screenshot({ path: mobileShotPath, fullPage: true });
  console.log(`Saved mobile preview screenshot: ${mobileShotPath}`);

  await browser.close();
  console.log("=== PREVIEW PAGE SCREENSHOT CAPTURED SUCCESSFULLY ===");
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});

