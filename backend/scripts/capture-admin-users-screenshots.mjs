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
  console.log("=== CAPTURING ADMIN USER MANAGEMENT SCREENSHOTS ===");

  const outputDir = path.resolve(__dirname, "../../docs/audits/screenshots/admin-users");
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 1. Resolve Admin User
  const adminRes = await query(
    `SELECT u.id, u.email, u.account_status, u.onboarding_completed, r.code as role
     FROM public.users u
     JOIN public.user_roles ur ON ur.user_id = u.id AND ur.is_primary = true
     JOIN public.roles r ON ur.role_id = r.id
     WHERE r.code = 'admin' LIMIT 1`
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

  // 2. Launch headless Chrome
  const chromePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const port = 9223;
  const userDataDir = `/tmp/chrome-admin-users-${Date.now()}`;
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
    console.log("Connecting directly to page CDP:", pageTarget.webSocketDebuggerUrl);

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

    // Viewport setup (Desktop 1440x900)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    async function waitForTableReady(timeout = 10000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const res = await send("Runtime.evaluate", {
          expression: `Boolean(!document.querySelector('.animate-pulse') && (document.querySelectorAll('tbody tr').length > 0 || (document.querySelector('h3') && document.querySelector('h3').innerText.includes('No '))))`
        });
        if (res.result?.value) {
          await sleep(600);
          return true;
        }
        await sleep(300);
      }
      return false;
    }

    console.log("Navigating to http://localhost:3000/admin/users...");
    await send("Page.navigate", { url: "http://localhost:3000/admin/users" });
    await waitForTableReady();

    // Ensure Light Mode first
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.remove('dark'); localStorage.setItem('theme', 'light');`,
    });
    await sleep(600);

    // 1. Screenshot: Students Tab (Light Mode)
    console.log("Capturing 01_admin_users_students_light.png...");
    const snap1 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "01_admin_users_students_light.png"), Buffer.from(snap1.data, "base64"));

    // 2. Click Aspirants Tab (Tab index 1)
    console.log("Switching to Aspirants tab...");
    await send("Runtime.evaluate", {
      expression: `
        const tabBtns = document.querySelectorAll('button');
        const aspBtn = Array.from(tabBtns).find(b => b.innerText && b.innerText.includes('ASPIRANTS'));
        if (aspBtn) aspBtn.click();
      `,
    });
    await waitForTableReady();

    console.log("Capturing 02_admin_users_aspirants_light.png...");
    const snap2 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "02_admin_users_aspirants_light.png"), Buffer.from(snap2.data, "base64"));

    // 3. Click Experts Tab (Tab index 2)
    console.log("Switching to Experts tab...");
    await send("Runtime.evaluate", {
      expression: `
        const tabBtns = document.querySelectorAll('button');
        const expBtn = Array.from(tabBtns).find(b => b.innerText && b.innerText.includes('EXPERTS'));
        if (expBtn) expBtn.click();
      `,
    });
    await waitForTableReady();

    console.log("Capturing 03_admin_users_experts_light.png...");
    const snap3 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "03_admin_users_experts_light.png"), Buffer.from(snap3.data, "base64"));

    // 4. Switch back to Students tab and toggle Filters
    console.log("Switching back to Students and opening Filters...");
    await send("Runtime.evaluate", {
      expression: `
        const tabBtns = document.querySelectorAll('button');
        const stuBtn = Array.from(tabBtns).find(b => b.innerText && b.innerText.includes('STUDENTS'));
        if (stuBtn) stuBtn.click();
      `,
    });
    await waitForTableReady();
    await send("Runtime.evaluate", {
      expression: `
        const allBtns = Array.from(document.querySelectorAll('button'));
        const filterBtn = allBtns.find(b => b.innerText && b.innerText.includes('Filters'));
        if (filterBtn) filterBtn.click();
      `,
    });
    await sleep(1000);

    console.log("Capturing 04_admin_users_filters_expanded.png...");
    const snap4 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "04_admin_users_filters_expanded.png"), Buffer.from(snap4.data, "base64"));

    // 5. Dark Mode Verification
    console.log("Enabling Dark Mode...");
    await send("Runtime.evaluate", {
      expression: `document.documentElement.classList.add('dark'); localStorage.setItem('theme', 'dark');`,
    });
    await sleep(1000);

    console.log("Capturing 05_admin_users_students_dark.png...");
    const snap5 = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outputDir, "05_admin_users_students_dark.png"), Buffer.from(snap5.data, "base64"));

    ws.close();
    console.log("=== SCREENSHOT CAPTURE COMPLETED SUCCESSFULLY ===");
  } finally {
    chromeProcess.kill();
  }
}

main().catch((err) => {
  console.error("Screenshot error:", err);
  process.exit(1);
});
