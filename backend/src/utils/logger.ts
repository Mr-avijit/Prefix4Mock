import { redactSensitiveData, sanitizeString } from "./redactor";

function formatLogMessage(level: "INFO" | "WARN" | "ERROR", msg: string, ...args: any[]): void {
  const timestamp = new Date().toISOString();
  const safeMsg = sanitizeString(msg);
  const safeArgs = args.map((arg) => {
    if (typeof arg === "string") return sanitizeString(arg);
    return redactSensitiveData(arg);
  });

  if (level === "ERROR") {
    console.error(`[${level}] ${timestamp} - ${safeMsg}`, ...safeArgs);
  } else if (level === "WARN") {
    console.warn(`[${level}] ${timestamp} - ${safeMsg}`, ...safeArgs);
  } else {
    console.log(`[${level}] ${timestamp} - ${safeMsg}`, ...safeArgs);
  }
}

export const logger = {
  info: (msg: string, ...args: any[]) => {
    formatLogMessage("INFO", msg, ...args);
  },
  warn: (msg: string, ...args: any[]) => {
    formatLogMessage("WARN", msg, ...args);
  },
  error: (msg: string, ...args: any[]) => {
    formatLogMessage("ERROR", msg, ...args);
  },
};
