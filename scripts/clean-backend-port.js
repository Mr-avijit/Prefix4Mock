const { execSync } = require("child_process");

/**
 * Safely inspects port 4000 and terminates only verified Prefix4Mock backend processes.
 * Will NOT terminate unrelated processes.
 */
function cleanBackendPort() {
  try {
    const lsof = execSync("lsof -nP -iTCP:4000 -sTCP:LISTEN", { encoding: "utf8" });
    const lines = lsof.trim().split("\n").slice(1);
    let killed = 0;

    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const pid = parts[1];
      if (pid) {
        try {
          const ps = execSync(`ps -p ${pid} -o command=`, { encoding: "utf8" });
          if (
            ps.includes("server.ts") ||
            ps.includes("dist/server.js") ||
            ps.includes("prefix4mock")
          ) {
            console.log(`[CLEAN-PORT] Terminating stale Prefix4Mock backend process (PID ${pid}: ${ps.trim()})...`);
            process.kill(Number(pid), "SIGTERM");
            killed++;
          } else {
            console.warn(`[CLEAN-PORT] Process ${pid} on port 4000 does not match Prefix4Mock signature (${ps.trim()}). Not terminating.`);
          }
        } catch {
          // Process may have already exited
        }
      }
    }

    if (killed === 0) {
      console.log("[CLEAN-PORT] No stale Prefix4Mock processes found on port 4000.");
    }
  } catch {
    console.log("[CLEAN-PORT] Port 4000 is completely free.");
  }
}

cleanBackendPort();

