import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { SessionService } from "../src/services/session.service.js";
import { query } from "../src/config/db.js";

async function main() {
  console.log("=== CAPTURING ONBOARDING THEME VERIFICATION SCREENSHOTS ===");

  // 1. Ensure user is in approved status with onboarding_completed = false
  const userRes = await query(
    `SELECT id, email, account_status, onboarding_completed FROM public.users WHERE email = $1`,
    ["rahulkarmakar963557@gmail.com"]
  );
  if (!userRes.rows.length) {
    throw new Error("Target user not found");
  }
  const user = userRes.rows[0];
  console.log("Found user:", user.email, "status:", user.account_status);

  // Generate tokens
  const session = await SessionService.createSession(
    {
      id: user.id,
      email: user.email,
      role: "student",
      accountStatus: "approved",
      onboardingCompleted: false,
    },
    { headers: {} }
  );

  const accessToken = session.accessToken;
  const refreshToken = session.refreshToken;
  console.log("Generated Access Token:", accessToken.slice(0, 15) + "...");

  // 2. Launch headless Chrome
  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const port = 9222;
  const userDataDir = `/tmp/chrome-onboarding-theme-${Date.now()}`;
  const chromeProcess = spawn(
    chromePath,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let retries = 20;
  let versionData = null;
  while (retries > 0) {
    try {
      await new Promise((r) => setTimeout(r, 500));
      const versionRes = await fetch(`http://127.0.0.1:${port}/json/version`);
      versionData = await versionRes.json();
      break;
    } catch (_) {
      retries--;
    }
  }

  if (!versionData) {
    chromeProcess.kill();
    throw new Error("Failed to connect to headless Chrome on port " + port);
  }

  const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
  const listData = await listRes.json();
  const pageTarget = listData.find((t) => t.type === "page") || listData[0];
  console.log("Connecting directly to page CDP:", pageTarget.webSocketDebuggerUrl);

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);

  let idCounter = 1;
  const pending = new Map();

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.id && pending.has(data.id)) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(new Error(JSON.stringify(data.error)));
        else resolve(data.result);
      }
    } catch (e) {
      console.error("ws parse error:", e);
    }
  };

  await new Promise((resolve) => ws.onopen = resolve);

  function callPage(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = idCounter++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await callPage("Network.enable");
  await callPage("Page.enable");
  await callPage("Runtime.enable");

  // Set cookies
  await callPage("Network.setCookie", {
    name: "app_access_token",
    value: accessToken,
    url: "http://localhost:3000",
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
  });

  await callPage("Network.setCookie", {
    name: "app_refresh_token",
    value: refreshToken,
    url: "http://localhost:3000",
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
  });

  const outDir = path.resolve(process.cwd(), "docs/audits/screenshots");
  fs.mkdirSync(outDir, { recursive: true });

  async function takeScreenshot(filename, width, height, isMobile = false) {
    await callPage("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: isMobile,
    });
    await new Promise((r) => setTimeout(r, 600));
    const result = await callPage("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const filePath = path.join(outDir, filename);
    fs.writeFileSync(filePath, Buffer.from(result.data, "base64"));
    console.log(`Saved screenshot: ${filename} (${width}x${height})`);
  }

  async function setTheme(mode) {
    await callPage("Runtime.evaluate", {
      expression: `
        localStorage.setItem("theme", "${mode}");
        if ("${mode}" === "dark") {
          document.documentElement.classList.add("dark");
        } else {
          document.documentElement.classList.remove("dark");
        }
      `,
    });
    await new Promise((r) => setTimeout(r, 400));
  }

  // --- 1. Reset user to step 1 temporarily for full lifecycle capture ---
  await query(
    `UPDATE public.users SET onboarding_step = 'identity', onboarding_completed = false WHERE id = $1`,
    [user.id]
  );
  await query(
    `UPDATE public.user_profiles SET onboarding_step = 'identity', onboarding_completed = false WHERE user_id = $1`,
    [user.id]
  );

  // Navigate to Onboarding
  await callPage("Page.navigate", { url: "http://localhost:3000/onboarding" });
  await new Promise((r) => setTimeout(r, 2500));

  // --- Step 1 Screenshots (Desktop) ---
  await setTheme("light");
  await takeScreenshot("student-step1-light.png", 1440, 960);

  await setTheme("dark");
  await takeScreenshot("student-step1-dark.png", 1440, 960);

  // --- Advance to Step 2 ---
  await callPage("Runtime.evaluate", {
    expression: `
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Continue to Step 2'));
      if (btn) btn.click();
    `,
  });
  await new Promise((r) => setTimeout(r, 1200));

  // --- Step 2 Screenshots (Desktop) ---
  await setTheme("light");
  await takeScreenshot("student-step2-light.png", 1440, 960);

  await setTheme("dark");
  await takeScreenshot("student-step2-dark.png", 1440, 960);

  // --- Tablet Layouts (768x1024) ---
  await setTheme("light");
  await takeScreenshot("tablet-step2-light.png", 768, 1024);

  await setTheme("dark");
  await takeScreenshot("tablet-step2-dark.png", 768, 1024);

  // --- Mobile Layouts (375x812) ---
  await setTheme("light");
  await takeScreenshot("mobile-step2-light.png", 375, 812, true);

  await setTheme("dark");
  await takeScreenshot("mobile-step2-dark.png", 375, 812, true);

  // --- Advance to Step 3 ---
  await callPage("Runtime.evaluate", {
    expression: `
      const submitBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Save & Continue to Step 3'));
      if (submitBtn) submitBtn.click();
    `,
  });
  await new Promise((r) => setTimeout(r, 1500));

  // --- Step 3 Screenshots ---
  await setTheme("light");
  await takeScreenshot("student-step3-light.png", 1440, 960);

  await setTheme("dark");
  await takeScreenshot("student-step3-dark.png", 1440, 960);

  // Reset user's onboarding_completed back to false and step to academic_info
  await query(
    `UPDATE public.users SET onboarding_step = 'academic_info', onboarding_completed = false WHERE id = $1`,
    [user.id]
  );
  await query(
    `UPDATE public.user_profiles SET onboarding_step = 'academic_info', onboarding_completed = false WHERE user_id = $1`,
    [user.id]
  );

  // Close Chrome
  ws.close();
  chromeProcess.kill();
  console.log("All screenshots captured and user state preserved successfully!");
  process.exit(0);
}

main().catch((err) => {
  console.error("Error capturing screenshots:", err);
  process.exit(1);
});
