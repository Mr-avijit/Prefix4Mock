import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

import { SessionService } from "../src/services/session.service.js";
import { query } from "../src/config/db.js";

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log("=== RUNNING ADMIN OVERVIEW MULTI-VIEWPORT VERIFICATION & SCREENSHOT CAPTURE ===");

  const outputDir = path.resolve(__dirname, "../../docs/audits/screenshots/admin-overview");
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 1. Resolve Admin User
  const adminRes = await query(
    `SELECT u.id, u.email, u.account_status, u.onboarding_completed, r.code as role
     FROM public.users u
     JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
     JOIN public.roles r ON ur.role_id = r.id
     WHERE r.code = 'admin' AND u.account_status = 'active'
     LIMIT 1`
  );

  if (!adminRes.rows.length) {
    throw new Error("Admin user not found");
  }
  const admin = adminRes.rows[0];
  console.log("Admin user:", admin.email, "ID:", admin.id);

  // Generate Admin Session tokens
  const session = await SessionService.createSession(
    {
      id: admin.id,
      email: admin.email,
      role: "admin",
      accountStatus: admin.account_status,
      onboardingCompleted: true,
    },
    { headers: {} }
  );

  const accessToken = session.accessToken;
  const refreshToken = session.refreshToken;

  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const port = 9226;
  const userDataDir = `/tmp/chrome-admin-overview-verify-${Date.now()}`;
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

  try {
    await sleep(2000);

    const listRes = await fetch(`http://127.0.0.1:${port}/json/list`);
    const listData = await listRes.json();
    const pageTarget = listData.find((t) => t.type === "page") || listData[0];
    console.log("Connected to page CDP:", pageTarget.webSocketDebuggerUrl);

    const ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);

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

    await new Promise((resolve) => (ws.onopen = resolve));

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = idCounter++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send("Page.enable");
    await send("DOM.enable");
    await send("Network.enable");

    // Set auth cookies for localhost:3000
    await send("Network.setCookie", {
      name: "app_access_token",
      value: accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
    });
    await send("Network.setCookie", {
      name: "app_session",
      value: accessToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
    });
    await send("Network.setCookie", {
      name: "app_refresh_token",
      value: refreshToken,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      secure: false,
    });

    async function waitForDashboardReady(timeout = 15000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const res = await send("Runtime.evaluate", {
          expression: `Boolean(!document.querySelector('.animate-pulse') && document.querySelectorAll('h1').length > 0)`,
        });
        if (res.result?.value) {
          await sleep(600);
          return true;
        }
        await sleep(300);
      }
      return false;
    }

    // 1. Desktop 1440x900 - Dark Mode
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    console.log("Navigating to http://localhost:3000/admin/dashboard...");
    await send("Page.navigate", { url: "http://localhost:3000/admin/dashboard" });
    await waitForDashboardReady();

    // Enforce Dark Mode
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });
    await sleep(800);

    console.log("Capturing 01_desktop_dark_overview.png...");
    const snap1 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "01_desktop_dark_overview.png"), Buffer.from(snap1.data, "base64"));

    // 2. Desktop 1440x900 - Light Mode
    console.log("Switching to Light Mode...");
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`,
    });
    await sleep(800);

    console.log("Capturing 02_desktop_light_overview.png...");
    const snap2 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "02_desktop_light_overview.png"), Buffer.from(snap2.data, "base64"));

    // Switch back to Dark Mode
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });
    await sleep(400);

    // 3. Test Analysis Window Toggle (Click "Last 30 Days")
    console.log("Testing Analysis Window: Clicking 'Last 30 Days'...");
    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const btn30d = btns.find(b => b.innerText && b.innerText.includes('Last 30 Days'));
        if (btn30d) btn30d.click();
      `,
    });
    await sleep(1500);

    console.log("Capturing 03_desktop_dark_30d_window.png...");
    const snap3 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "03_desktop_dark_30d_window.png"), Buffer.from(snap3.data, "base64"));

    // Switch back to 7 Days
    await send("Runtime.evaluate", {
      expression: `
        const btns = Array.from(document.querySelectorAll('button'));
        const btn7d = btns.find(b => b.innerText && b.innerText.includes('Last 7 Days'));
        if (btn7d) btn7d.click();
      `,
    });
    await sleep(1000);

    // 4. Laptop Viewport (1024x768) - Dark Mode
    console.log("Emulating Laptop Viewport (1024x768)...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await sleep(600);

    console.log("Capturing 04_laptop_dark_overview.png...");
    const snap4 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "04_laptop_dark_overview.png"), Buffer.from(snap4.data, "base64"));

    // 5. Tablet Viewport (768x1024 - iPad) - Dark Mode
    console.log("Emulating Tablet Viewport (768x1024) Dark Mode...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 1024,
      deviceScaleFactor: 2,
      mobile: false,
    });
    await sleep(600);

    console.log("Capturing 05_tablet_dark_overview.png...");
    const snap5 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "05_tablet_dark_overview.png"), Buffer.from(snap5.data, "base64"));

    // 6. Tablet Viewport (768x1024) - Light Mode
    console.log("Emulating Tablet Viewport (768x1024) Light Mode...");
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`,
    });
    await sleep(600);

    console.log("Capturing 06_tablet_light_overview.png...");
    const snap6 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "06_tablet_light_overview.png"), Buffer.from(snap6.data, "base64"));

    // Switch back to Dark Mode
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });

    // 7. Mobile Viewport (390x844 - iPhone 14) - Dark Mode
    console.log("Emulating Mobile Viewport (390x844) Dark Mode...");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 3,
      mobile: true,
    });
    await sleep(800);

    // Horizontal overflow evaluation
    const overflowEval = await send("Runtime.evaluate", {
      expression: `({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        hasOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
      })`,
      returnByValue: true,
    });
    console.log("Mobile overflow evaluation:", overflowEval.result?.value);

    console.log("Capturing 07_mobile_dark_overview.png...");
    const snap7 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "07_mobile_dark_overview.png"), Buffer.from(snap7.data, "base64"));

    // 8. Mobile Viewport (390x844) - Light Mode
    console.log("Emulating Mobile Viewport (390x844) Light Mode...");
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`,
    });
    await sleep(600);

    console.log("Capturing 08_mobile_light_overview.png...");
    const snap8 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "08_mobile_light_overview.png"), Buffer.from(snap8.data, "base64"));

    ws.close();
    console.log("=== MULTI-VIEWPORT VERIFICATION COMPLETED SUCCESSFULLY ===");
  } finally {
    chromeProcess.kill();
  }
}

main().catch((err) => {
  console.error("Verification error:", err);
  process.exit(1);
});
